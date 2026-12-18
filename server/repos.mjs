// Shared account and match-room records. Callers supply a synchronous SQL
// adapter. The Node process uses a local SQLite file. Cloudflare keeps the
// same rows inside Durable Objects, so a restart does not drop accounts or
// an unfinished match. Match rows store the engine state, never a public view.

export const SCHEMA=`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_n INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS decks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  counts_json TEXT NOT NULL,
  local_id TEXT,
  cover_id TEXT,
  shared INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS decks_user_local
  ON decks(user_id, local_id) WHERE local_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS login_failures (
  id TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  revision INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  first_choice TEXT NOT NULL,
  first_player INTEGER,
  seed INTEGER,
  winner INTEGER,
  log_json TEXT NOT NULL,
  match_json TEXT,
  seats_json TEXT NOT NULL,
  host_id TEXT NOT NULL,
  guest_id TEXT
);
CREATE TABLE IF NOT EXISTS room_directory (
  code TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  guest_id TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS coach_identities (
  user_id TEXT PRIMARY KEY,
  anonymous_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS coach_matches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  anonymous_id TEXT NOT NULL,
  engine TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  pool_json TEXT NOT NULL,
  ai_version TEXT NOT NULL,
  deck_json TEXT NOT NULL,
  header_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed INTEGER,
  winner INTEGER,
  end_reason TEXT
);
CREATE INDEX IF NOT EXISTS coach_matches_user ON coach_matches(user_id, created_at);
CREATE TABLE IF NOT EXISTS coach_steps (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  step INTEGER NOT NULL,
  client_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, client_key)
);
CREATE INDEX IF NOT EXISTS coach_steps_match ON coach_steps(user_id, match_id, step);
CREATE TABLE IF NOT EXISTS coach_demos (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  step INTEGER NOT NULL,
  client_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, client_key)
);
CREATE TABLE IF NOT EXISTS coach_debug_replays (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  client_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, client_key)
);
CREATE TABLE IF NOT EXISTS coach_policies (
  user_id TEXT PRIMARY KEY,
  policy_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS white_sword_stats (
  policy TEXT NOT NULL,
  bucket TEXT NOT NULL,
  ai_first INTEGER NOT NULL CHECK(ai_first IN (0,1)),
  cover INTEGER NOT NULL CHECK(cover IN (0,1)),
  wins INTEGER NOT NULL CHECK(wins>=0),
  losses INTEGER NOT NULL CHECK(losses>=0),
  PRIMARY KEY(policy,bucket,ai_first,cover)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS white_sword_receipts (
  receipt_hash TEXT PRIMARY KEY,
  quota_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS white_sword_receipts_quota ON white_sword_receipts(quota_hash);
CREATE INDEX IF NOT EXISTS white_sword_receipts_expiry ON white_sword_receipts(expires_at);
`;

// Existing account databases predate deck covers and the public-share flag.
// Add those columns in place; never rebuild the table or drop rows.
export function ensureDeckColumns(columnNames,exec){
 const names=columnNames();
 if(!names.includes('cover_id'))exec('ALTER TABLE decks ADD COLUMN cover_id TEXT');
 if(!names.includes('shared'))exec('ALTER TABLE decks ADD COLUMN shared INTEGER NOT NULL DEFAULT 0');
 exec('CREATE INDEX IF NOT EXISTS decks_shared_updated ON decks(shared, updated_at)');
}

export function roomTtl(status){
 if(status==='playing')return 6*60*60*1000;
 if(status==='finished')return 20*60*1000;
 return 45*60*1000;
}

function userFromRow(row){
 if(!row)return null;
 return {
  id:row.id,username:row.username,usernameKey:row.username_key,
  password:{salt:row.password_salt,hash:row.password_hash,n:row.password_n},
  createdAt:row.created_at
 };
}
function deckFromRow(row){
 return {
  id:row.id,name:row.name,title:row.title,
  counts:JSON.parse(row.counts_json),
  localId:row.local_id||null,coverId:row.cover_id||null,updatedAt:row.updated_at,
  shared:Number(row.shared)===1
 };
}
function roomFromRow(row){
 if(!row)return null;
 return {
  code:row.code,status:row.status,revision:row.revision,
  createdAt:row.created_at,updatedAt:row.updated_at,
  firstChoice:row.first_choice,
  first:row.first_player==null?null:row.first_player,
  seed:row.seed==null?null:row.seed,
  winner:row.winner==null?null:row.winner,
  log:JSON.parse(row.log_json),
  match:row.match_json?JSON.parse(row.match_json):null,
  seats:JSON.parse(row.seats_json)
 };
}

export function createRepositories(sql){
 function pruneTable(table,now){
  const rows=sql.all('SELECT code,status,updated_at AS updatedAt FROM '+table);
  const gone=[];
  for(const row of rows){
   if(now>row.updatedAt+roomTtl(row.status)){
    sql.run('DELETE FROM '+table+' WHERE code=?',row.code);
    gone.push(row.code);
   }
  }
  return gone;
 }
 function countOpen(table,userId){
  const row=sql.get('SELECT COUNT(*) AS n FROM '+table+' WHERE status!=\'finished\' AND (host_id=? OR guest_id=?)',userId,userId);
  return Number(row?.n||0);
 }
 function listOpen(table,userId){
  return sql.all('SELECT code, host_id AS hostId, guest_id AS guestId, status, created_at AS createdAt, updated_at AS updatedAt FROM '+table+" WHERE status!='finished' AND (host_id=? OR guest_id=?) ORDER BY updated_at ASC, created_at ASC",userId,userId);
 }
 return {
  findUserByKey(key){
   return userFromRow(sql.get('SELECT * FROM users WHERE username_key=?',key));
  },
  insertUser(user){
   sql.run(`INSERT INTO users (id,username,username_key,password_salt,password_hash,password_n,created_at)
    VALUES (?,?,?,?,?,?,?)`,user.id,user.username,user.usernameKey,user.password.salt,user.password.hash,user.password.n,user.createdAt);
  },
  findSessionUser(tokenHash,now){
   const row=sql.get('SELECT user_id,expires_at FROM sessions WHERE token_hash=?',tokenHash);
   if(!row||row.expires_at<=now)return null;
   return userFromRow(sql.get('SELECT * FROM users WHERE id=?',row.user_id));
  },
  insertSession(tokenHash,userId,expiresAt){
   sql.run('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',tokenHash,userId,expiresAt);
  },
  deleteSession(tokenHash){sql.run('DELETE FROM sessions WHERE token_hash=?',tokenHash);},
  listDecks(userId){
   return sql.all('SELECT * FROM decks WHERE user_id=? ORDER BY updated_at DESC',userId).map(deckFromRow);
  },
  findDeck(userId,deckId){
   const row=sql.get('SELECT * FROM decks WHERE user_id=? AND id=?',userId,deckId);
   return row?deckFromRow(row):null;
  },
  findDeckByLocal(userId,localId){
   const row=sql.get('SELECT * FROM decks WHERE user_id=? AND local_id=?',userId,localId);
   return row?deckFromRow(row):null;
  },
  countDecks(userId){
   return Number(sql.get('SELECT COUNT(*) AS n FROM decks WHERE user_id=?',userId)?.n||0);
  },
  insertDeck(userId,deck){
   sql.run(`INSERT INTO decks (id,user_id,name,title,counts_json,local_id,cover_id,shared,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?)`,deck.id,userId,deck.name,deck.title,JSON.stringify(deck.counts),deck.localId,deck.coverId||null,deck.shared===true?1:0,deck.updatedAt);
  },
  updateDeck(userId,deck){
   sql.run(`UPDATE decks SET name=?,title=?,counts_json=?,local_id=?,cover_id=?,updated_at=? WHERE user_id=? AND id=?`,
    deck.name,deck.title,JSON.stringify(deck.counts),deck.localId,deck.coverId||null,deck.updatedAt,userId,deck.id);
  },
  setDeckShared(userId,deckId,shared,updatedAt){
   sql.run('UPDATE decks SET shared=?, updated_at=? WHERE user_id=? AND id=?',shared?1:0,updatedAt,userId,deckId);
  },
  listSharedDecks(limit=80){
   return sql.all(`SELECT decks.*, users.username AS owner_name
    FROM decks JOIN users ON users.id=decks.user_id
    WHERE decks.shared=1
    ORDER BY decks.updated_at DESC
    LIMIT ?`,limit).map(row=>{
    const deck=deckFromRow(row);
    deck.owner=row.owner_name;
    return deck;
   });
  },
  deleteDeck(userId,deckId){
   sql.run('DELETE FROM decks WHERE user_id=? AND id=?',userId,deckId);
  },
  failure(id,now){
   const row=sql.get('SELECT attempts,reset_at FROM login_failures WHERE id=?',id);
   if(!row||row.reset_at<=now)return null;
   return {count:row.attempts,reset:row.reset_at};
  },
  noteFailure(id,now,windowMs){
   const row=sql.get('SELECT attempts,reset_at FROM login_failures WHERE id=?',id);
   if(!row||row.reset_at<=now){
    sql.run('INSERT INTO login_failures (id,attempts,reset_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET attempts=excluded.attempts, reset_at=excluded.reset_at',
     id,1,now+windowMs);
   }else sql.run('UPDATE login_failures SET attempts=attempts+1 WHERE id=?',id);
  },
  clearFailure(id){sql.run('DELETE FROM login_failures WHERE id=?',id);},
  expireWhiteSwordReceipts(now){
   sql.run('DELETE FROM white_sword_receipts WHERE expires_at<=?',now);
  },
  hasWhiteSwordReceipt(key){
   return !!sql.get('SELECT 1 FROM white_sword_receipts WHERE receipt_hash=?',key);
  },
  whiteSwordUsage(key){
   return Number(sql.get('SELECT COUNT(*) AS n FROM white_sword_receipts WHERE quota_hash=?',key).n);
  },
  insertWhiteSwordReceipt(key,quota,expiry){
   sql.run('INSERT INTO white_sword_receipts(receipt_hash,quota_hash,expires_at) VALUES(?,?,?)',key,quota,expiry);
  },
  addWhiteSwordResult(policy,bucket,first,cover,win){
   sql.run(`INSERT INTO white_sword_stats(policy,bucket,ai_first,cover,wins,losses)
    VALUES(?,?,?,?,?,?) ON CONFLICT(policy,bucket,ai_first,cover)
    DO UPDATE SET wins=wins+excluded.wins,losses=losses+excluded.losses`,
    policy,bucket,first,cover,win,1-win);
  },
  pruneRooms(now){return pruneTable('rooms',now);},
  countOpenRooms(userId){return countOpen('rooms',userId);},
  listOpenRooms(userId){return listOpen('rooms',userId);},
  roomExists(code){return !!sql.get('SELECT code FROM rooms WHERE code=?',code);},
  loadRoom(code){return roomFromRow(sql.get('SELECT * FROM rooms WHERE code=?',code));},
  saveRoom(room){
   const guest=room.seats[1]?.userId||null;
   sql.run(`INSERT INTO rooms (code,status,revision,created_at,updated_at,first_choice,first_player,seed,winner,log_json,match_json,seats_json,host_id,guest_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(code) DO UPDATE SET
     status=excluded.status,revision=excluded.revision,updated_at=excluded.updated_at,
     first_choice=excluded.first_choice,first_player=excluded.first_player,seed=excluded.seed,
     winner=excluded.winner,log_json=excluded.log_json,match_json=excluded.match_json,
     seats_json=excluded.seats_json,host_id=excluded.host_id,guest_id=excluded.guest_id`,
   room.code,room.status,room.revision,room.createdAt,room.updatedAt,room.firstChoice,
   room.first==null?null:room.first,room.seed==null?null:room.seed,room.winner==null?null:room.winner,
   JSON.stringify(room.log.map(entry=>{
    const cards=(Array.isArray(entry.cards)?entry.cards:[])
     .filter(card=>card&&[0,1].includes(card.owner)&&
      typeof card.cardId==='string'&&card.cardId.length>0&&card.cardId.length<=80&&
      ['hand','reveal','outside','removed'].includes(card.kind))
     .slice(0,50).map(card=>({
      owner:card.owner,cardId:card.cardId,kind:card.kind,
      label:String(card.label||'').slice(0,60),
      name:String(card.name||card.cardId).slice(0,120)
     }));
    return {text:String(entry.text||'').slice(0,500),
     ...(cards.length?{cards}:{})};
   }).slice(-80)),
   room.match?JSON.stringify(room.match):null,
   JSON.stringify(room.seats),room.seats[0].userId,guest);
  },
  deleteRoom(code){sql.run('DELETE FROM rooms WHERE code=?',code);},
  pruneDirectory(now){return pruneTable('room_directory',now);},
  countOpenDirectory(userId){return countOpen('room_directory',userId);},
  listOpenDirectory(userId){return listOpen('room_directory',userId);},
  directoryExists(code){return !!sql.get('SELECT code FROM room_directory WHERE code=?',code);},
  insertDirectory(row){
   sql.run(`INSERT INTO room_directory (code,host_id,guest_id,status,created_at,updated_at) VALUES (?,?,?,?,?,?)`,
    row.code,row.hostId,row.guestId,row.status,row.createdAt,row.updatedAt);
  },
  markDirectory(row){
   sql.run('UPDATE room_directory SET guest_id=COALESCE(?,guest_id), status=?, updated_at=? WHERE code=?',
    row.guestId||null,row.status,row.updatedAt,row.code);
  },
  deleteDirectory(code){sql.run('DELETE FROM room_directory WHERE code=?',code);},
  coachIdentity(userId){
   const row=sql.get('SELECT anonymous_id AS anonymousId FROM coach_identities WHERE user_id=?',userId);
   return row?.anonymousId||null;
  },
  insertCoachIdentity(userId,anonymousId,createdAt){
   sql.run('INSERT INTO coach_identities (user_id,anonymous_id,created_at) VALUES (?,?,?)',userId,anonymousId,createdAt);
  },
  coachMatchCount(userId){
   return Number(sql.get('SELECT COUNT(*) AS n FROM coach_matches WHERE user_id=?',userId)?.n||0);
  },
  coachMatch(userId,matchId){
   return sql.get(`SELECT id,user_id AS userId,anonymous_id AS anonymousId,engine,engine_version AS engineVersion,
    pool_json AS poolJson,ai_version AS aiVersion,deck_json AS deckJson,header_json AS headerJson,
    created_at AS createdAt,updated_at AS updatedAt,completed,winner,end_reason AS endReason
    FROM coach_matches WHERE user_id=? AND id=?`,userId,matchId);
  },
  insertCoachMatch(row){
   sql.run(`INSERT INTO coach_matches (id,user_id,anonymous_id,engine,engine_version,pool_json,ai_version,deck_json,header_json,created_at,updated_at,completed,winner,end_reason)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
   row.id,row.userId,row.anonymousId,row.engine,row.engineVersion,row.poolJson,row.aiVersion,row.deckJson,row.headerJson,
   row.createdAt,row.updatedAt,null,null,null);
  },
  touchCoachMatch(userId,matchId,updatedAt){
   sql.run('UPDATE coach_matches SET updated_at=? WHERE user_id=? AND id=?',updatedAt,userId,matchId);
  },
  labelCoachMatch(userId,matchId,label,updatedAt){
   sql.run('UPDATE coach_matches SET completed=?, winner=?, end_reason=?, updated_at=? WHERE user_id=? AND id=?',
    label.completed?1:0,label.winner,label.endReason,updatedAt,userId,matchId);
  },
  listCoachMatches(userId){
   return sql.all(`SELECT id,engine,ai_version AS aiVersion,deck_json AS deckJson,header_json AS headerJson,created_at AS createdAt,updated_at AS updatedAt,
    completed,winner,end_reason AS endReason,
    (SELECT COUNT(*) FROM coach_steps s WHERE s.user_id=coach_matches.user_id AND s.match_id=coach_matches.id) AS steps,
    (SELECT COUNT(*) FROM coach_demos d WHERE d.user_id=coach_matches.user_id AND d.match_id=coach_matches.id) AS demos
    FROM coach_matches WHERE user_id=? ORDER BY created_at DESC, id DESC`,userId);
  },
  coachStepCount(userId,matchId){
   return Number(sql.get('SELECT COUNT(*) AS n FROM coach_steps WHERE user_id=? AND match_id=?',userId,matchId)?.n||0);
  },
  coachStepByKey(userId,clientKey){
   return sql.get('SELECT id,match_id AS matchId,step,payload_json AS payloadJson FROM coach_steps WHERE user_id=? AND client_key=?',userId,clientKey);
  },
  insertCoachStep(row){
   sql.run('INSERT INTO coach_steps (id,match_id,user_id,step,client_key,payload_json,created_at) VALUES (?,?,?,?,?,?,?)',
    row.id,row.matchId,row.userId,row.step,row.clientKey,row.payloadJson,row.createdAt);
  },
  listCoachSteps(userId,matchId){
   return sql.all('SELECT id,step,payload_json AS payloadJson,created_at AS createdAt FROM coach_steps WHERE user_id=? AND match_id=? ORDER BY step ASC',userId,matchId);
  },
  coachDemoByKey(userId,clientKey){
   return sql.get('SELECT id,match_id AS matchId,step,payload_json AS payloadJson FROM coach_demos WHERE user_id=? AND client_key=?',userId,clientKey);
  },
  coachDemoCount(userId){
   return Number(sql.get('SELECT COUNT(*) AS n FROM coach_demos WHERE user_id=?',userId)?.n||0);
  },
  insertCoachDemo(row){
   sql.run('INSERT INTO coach_demos (id,match_id,user_id,step,client_key,payload_json,created_at) VALUES (?,?,?,?,?,?,?)',
    row.id,row.matchId,row.userId,row.step,row.clientKey,row.payloadJson,row.createdAt);
  },
  updateCoachDemo(userId,clientKey,payloadJson){
   sql.run('UPDATE coach_demos SET payload_json=? WHERE user_id=? AND client_key=?',payloadJson,userId,clientKey);
  },
  listCoachDemos(userId,matchId=null){
   return matchId
    ?sql.all('SELECT id,match_id AS matchId,step,payload_json AS payloadJson,created_at AS createdAt FROM coach_demos WHERE user_id=? AND match_id=? ORDER BY step ASC',userId,matchId)
    :sql.all('SELECT id,match_id AS matchId,step,payload_json AS payloadJson,created_at AS createdAt FROM coach_demos WHERE user_id=? ORDER BY created_at DESC',userId);
  },
  coachDemo(userId,demoId){
   return sql.get('SELECT id,match_id AS matchId,step,payload_json AS payloadJson,created_at AS createdAt FROM coach_demos WHERE user_id=? AND id=?',userId,demoId);
  },
  coachDebugByKey(userId,clientKey){
   return sql.get('SELECT id,match_id AS matchId,payload_json AS payloadJson FROM coach_debug_replays WHERE user_id=? AND client_key=?',userId,clientKey);
  },
  coachDebugCount(userId){
   return Number(sql.get('SELECT COUNT(*) AS n FROM coach_debug_replays WHERE user_id=?',userId)?.n||0);
  },
  insertCoachDebug(row){
   sql.run('INSERT INTO coach_debug_replays (id,match_id,user_id,client_key,payload_json,created_at) VALUES (?,?,?,?,?,?)',
    row.id,row.matchId,row.userId,row.clientKey,row.payloadJson,row.createdAt);
  },
  coachDebugForMatch(userId,matchId){
   return sql.get('SELECT id,length(payload_json) AS bytes,created_at AS createdAt FROM coach_debug_replays WHERE user_id=? AND match_id=?',userId,matchId);
  },
  coachDebug(userId,replayId){
   return sql.get('SELECT id,match_id AS matchId,payload_json AS payloadJson,created_at AS createdAt FROM coach_debug_replays WHERE user_id=? AND id=?',userId,replayId);
  },
  deleteCoachMatch(userId,matchId){
   sql.run('DELETE FROM coach_steps WHERE user_id=? AND match_id=?',userId,matchId);
   sql.run('DELETE FROM coach_demos WHERE user_id=? AND match_id=?',userId,matchId);
   sql.run('DELETE FROM coach_debug_replays WHERE user_id=? AND match_id=?',userId,matchId);
   sql.run('DELETE FROM coach_matches WHERE user_id=? AND id=?',userId,matchId);
  },
  deleteCoachDemo(userId,demoId){
   sql.run('DELETE FROM coach_demos WHERE user_id=? AND id=?',userId,demoId);
  },
  deleteCoachDebug(userId,replayId){
   sql.run('DELETE FROM coach_debug_replays WHERE user_id=? AND id=?',userId,replayId);
  },
  listCoachTrainingSteps(userId,limit){
   return sql.all('SELECT payload_json AS payloadJson FROM coach_steps WHERE user_id=? ORDER BY created_at DESC, step DESC LIMIT ?',userId,limit).reverse();
  },
  coachPolicy(userId){
   return sql.get('SELECT policy_json AS policyJson, created_at AS createdAt FROM coach_policies WHERE user_id=?',userId);
  },
  saveCoachPolicy(userId,policyJson,createdAt){
   sql.run('DELETE FROM coach_policies WHERE user_id=?',userId);
   sql.run('INSERT INTO coach_policies (user_id,policy_json,created_at) VALUES (?,?,?)',userId,policyJson,createdAt);
  },
  deleteCoachPolicy(userId){
   sql.run('DELETE FROM coach_policies WHERE user_id=?',userId);
  },
  deleteCoachUser(userId){
   sql.run('DELETE FROM coach_steps WHERE user_id=?',userId);
   sql.run('DELETE FROM coach_demos WHERE user_id=?',userId);
   sql.run('DELETE FROM coach_debug_replays WHERE user_id=?',userId);
   sql.run('DELETE FROM coach_matches WHERE user_id=?',userId);
   sql.run('DELETE FROM coach_policies WHERE user_id=?',userId);
  }
 };
}

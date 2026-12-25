// Original vector emblems for the 109 deck identities. Reprints use the same
// design. No portraits, game logos, remote fonts or network image requests.
const palettes={
 purple:['#211045','#8641cf','#e9baff','#ffda88'],
 green:['#052c35','#007f76','#7cfada','#ffe399'],
 red:['#3c1228','#c62e50','#ffb5a1','#ffdf85']
};
const typeName={character:'角色',event:'事件',field:'場域'};
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

// Paths are centred at the origin. Inner contours are cut out with evenodd.
const icons={
 crown:'M-51-26-23-7 0-45 23-7 51-26 34 24H-34ZM-34 29H34V38H-34ZM0-20-9 1 0 15 9 1Z',
 rook:'M-38-43H-20V-28H-9V-43H9V-28H20V-43H38V-15L25-6 29 21H-29L-25-6-38-15ZM-36 26H36L42 42H-42ZM-6-6V15H6V-6Z',
 knight:'M-35 28Q-33 9-14 1L5-12-12-10-33 0-45-14-24-35-28-50-6-42Q36-42 36 27ZM-18-24-6-28-12-19ZM-39 32H39L44 44H-44ZM10-33Q31-12 15 14L27 18Q33-22 10-33Z',
 king:'M-5-52H5V-42H16V-33H5V-25L27-30 37-15 20 3 26 23H-26L-20 3-37-15-27-30-5-25V-33H-16V-42H-5ZM-35 28H35L41 42H-41ZM0-16-9-6 0 6 9-6Z',
 shield:'M0-49 41-32 36 10Q31 29 0 49-31 29-36 10L-41-32ZM0-36 30-24 24 11 0 34-24 11-30-24ZM-5-26H5V-11H20V-2H5L0 21-5-2H-20V-11H-5Z',
 saber:'M-9-28 0-53 9-28 6 11 34 5 30 19 6 22 5 41 10 44 0 52-10 44-5 41-6 22-30 19-34 5-6 11ZM0-32-3 4 0 12 3 4Z',
 wing:'M-44 35-20-23 53-44 29-19-10-11 22-11 6 4-19 4 1 11-12 21-25 17-31 38-50 47Z',
 flame:'M-2-52Q9-27-13-12L-19-34Q-63 31-5 48-23 22 2 3 1 17 11 21 15 16 17 7 31 30 6 48 53 35 31-20L23-6Q22-33-2-52Z',
 rose:'M0-48 32-38 46-3 26 24 6 30 17 42 37 31 30 46 0 51-30 46-37 31-17 42-6 30-26 24-46-3-32-38ZM-33-17-5 17 23 3 25-26 38-3 21 17-4 24-32 9ZM-23-31 15-34 20-14-1 7-16-8 4-25-18-18ZM-5-9 6-16 5-7 0-4Z',
 moon:'M35-33A46 46 0 1 0 43 21A38 38 0 0 1 35-33ZM26-20 31-5 46 0 31 5 26 20 21 5 6 0 21-5Z',
 sun:'M0-52 10-27 35-37 27-10 52 0 27 10 35 37 10 27 0 52-10 27-35 37-27 10-52 0-27-10-35-37-10-27ZM0-18A18 18 0 1 0 0 18 18 18 0 0 0 0-18Z',
 lotus:'M0-46Q30-10 0 24-30-10 0-46ZM-10 27Q-42 21-48-20-26-16-22-5-22 14-10 27ZM10 27Q42 21 48-20 26-16 22-5 22 14 10 27ZM-48 18 0 34 48 18 27 42H-27Z',
 crystal:'M0-53 33-20 27 22 0 51-27 22-33-20ZM0-35-10-16 0 30 10-16ZM-22-12-16 16-6 30-15-12ZM22-12 16 16 6 30 15-12Z',
 clock:'M-34-44H34V-35H29Q29-12 8 0 29 12 29 35H34V44H-34V35H-29Q-29 12-8 0-29-12-29-35H-34ZM-21-35Q-21-13 0-5 21-13 21-35ZM-21 35 0 16 21 35Z',
 flask:'M-17-47H17V-38H12V-11L41 31 36 41H-36L-41 31-12-11V-38H-17ZM-5-38V-8L-17 8 19 11 5-8V-38ZM-16 17-22 27-11 29-8 21ZM9 22 13 30 21 24 16 18Z',
 lens:'M0-46A46 46 0 1 0 0 46 46 46 0 0 0 0-46ZM0-36A36 36 0 1 0 0 36 36 36 0 0 0 0-36ZM0-28 24-14 24 14 0 28-24 14-24-14ZM0-13 12-6 12 6 0 13-12 6-12-6Z',
 beacon:'M-51-26-15-10 0-48 15-10 51-26 28 2 7 8 0 47-7 8-28 2ZM0-21-6-2 0 5 6-2ZM-46 8-16 17-10 37-31 25ZM46 8 16 17 10 37 31 25Z',
 ship:'M-54-7H-19V-21H-4V-37H9V-21H18L28-7H54L29 19H-31ZM-51 28-24 24 0 29 24 24 51 28 25 37 0 33-25 37Z',
 wheel:'M-12-49H12L15-35 35-39 43-23 34-12 49-8V8L34 12 43 23 35 39 15 35 12 49H-12L-15 35-35 39-43 23-34 12-49 8V-8L-34-12-43-23-35-39-15-35ZM0-27A27 27 0 1 0 0 27 27 27 0 0 0 0-27ZM0-16 14-8 14 8 0 16-14 8-14-8Z',
 tower:'M-42 41V-8L-28-27-20-15V-25L0-50 20-25V-15L28-27 42-8V41H12V16Q0-1-12 16V41ZM0-31-7-17 0-10 7-17ZM-34 2V21H-27V2ZM34 2V21H27V2Z',
 paw:'M-33 30Q-38 18-12-3-1-10 12-3 38 18 33 30 28 43 0 34-28 43-33 30ZM-28-26A10 15 0 1 0-8-26 10 15 0 1 0-28-26ZM28-26A10 15 0 1 0 8-26 10 15 0 1 0 28-26ZM-48-5A9 13 0 1 0-30-5 9 13 0 1 0-48-5ZM48-5A9 13 0 1 0 30-5 9 13 0 1 0 48-5Z',
 pizza:'M-48-28Q0-57 48-28L0 50ZM-36-25Q0-44 36-25L32-19Q0-36-32-19ZM-19-10A7 7 0 1 0-5-10 7 7 0 1 0-19-10ZM6-14A6 6 0 1 0 18-14 6 6 0 1 0 6-14ZM-7 12A7 7 0 1 0 7 12 7 7 0 1 0-7 12Z',
 banner:'M-36-44H-27V-39Q-9-51 12-39L41-42 32-20 41 5Q20 14 2 4L-27 6V45H-36ZM5-34 0-23-11-19 0-15 5-4 10-15 21-19 10-23Z',
 bolt:'M-4-47H35L6-7H33L-27 51-10 10H-38Z',
 heart:'M0 44-37 4C-63-28-22-59 0-28 22-59 63-28 37 4ZM-14-6 0 23 14-6 0 0Z'
};
const motifs=[
 // 001–033
 'banner flame rose saber moon crystal clock lotus knight shield lens saber king flask king knight crown',
 'wing saber shield moon beacon flame saber wheel shield ship heart banner crystal wheel wing king',
 // 034–067
 'shield wing knight sun saber rose crown king flask crystal rook lotus heart rose wheel lens saber sun shield knight banner',
 'rook shield wheel lens knight wing wheel heart bolt banner saber flask rook',
 // 068–100
 'paw flame saber rose shield wing knight moon crystal pizza wing heart rose lotus heart moon sun flask crown banner rose',
 'wheel king knight crown beacon tower banner sun rook tower pizza ship',
 // 101–109
 'flame crystal king shield flask wheel beacon ship banner'
].join(' ').split(' ');

export function emblemCard(c){
 const n=c.id.slice(-3),i=Number(n);
 const [dark,mid,light,gold]=palettes[c.color];
 const motif=motifs[i-1];
 if(!icons[motif])throw Error('Missing CGH emblem for '+c.id);
 const tilt=[-24,0,18,45,65,90,120][i%7];
 const trim=c.rarity==='SR'||c.raid?gold:light;
 const size=Math.min(26,Math.floor(197/[...c.name].reduce((w,t)=>w+(t.charCodeAt(0)>127?1:.62),0)));
 const count=4+i%5;
 const rays=Array.from({length:count},(_,j)=>'<use xlink:href="#ray" transform="rotate('+Math.round(360*j/count)+')"/>').join('');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 224 314" width="224" height="314">
 <title>${c.id} · ${xml(c.name)}</title>
 <defs>
 <radialGradient id="sky"><stop stop-color="${light}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
 <linearGradient id="metal" x2=".38" y2="1"><stop stop-color="white"/><stop offset=".5" stop-color="${trim}"/><stop offset=".52" stop-color="${c.raid?light:gold}"/><stop offset="1" stop-color="${trim}"/></linearGradient>
 <path id="ray" d="M0-62 -19-89 0-152 19-89Z M0-74 -12-91 0-127 12-91Z" fill-rule="evenodd"/>
 <clipPath id="crop"><rect x="3" y="3" width="218" height="308" rx="10"/></clipPath>
 </defs>
 <rect x="1" y="1" width="222" height="312" rx="11" fill="${dark}" stroke="${trim}" stroke-width="2"/>
 <g clip-path="url(#crop)">
 <g transform="translate(112 120)">
 <circle r="151" fill="url(#sky)"/>
 <g transform="rotate(${tilt})" fill="${trim}" stroke="${light}" stroke-width=".8" opacity=".33">${rays}</g>
 <g fill="none" stroke="${light}" transform="rotate(${i*17%360})">
 <circle r="82" stroke-width="5" stroke-dasharray="1 7" opacity=".48"/>
 <circle r="73" stroke-width="2" stroke-dasharray="76 4 9 26"/>
 <rect x="-48" y="-48" width="96" height="96" stroke="${gold}" transform="rotate(45)"/></g>
 <circle r="59" fill="${dark}" stroke="${trim}" stroke-width="2"/>
 <circle r="54" fill="none" stroke="${mid}" stroke-width="2"/>
 <path fill="url(#metal)" fill-rule="evenodd" d="${icons[motif]}"/>
 <path d="M-96 0-83-6-70 0-83 6ZM96 0 83-6 70 0 83 6Z" fill="${gold}"/>
 </g>
 <path fill="${dark}" d="M0 0H224V41H62L51 51H0ZM0 198 52 207H172L224 198V314H0Z"/>
 <path fill="url(#metal)" d="M0 0H57V38L47 48H0ZM0 201 52 210H172L224 201V204L172 213H52L0 204Z"/>
 <g font-family="sans-serif" font-weight="bold" fill="white" text-anchor="middle">
 <text x="28" y="37" fill="${dark}" font-size="38">${c.energy}</text>
 <text x="91" y="28" font-size="19">AP ${c.ap}</text>
 <text x="176" y="29" fill="${trim}" font-size="26">${n}</text>
 <text x="112" y="242" font-size="${size}">${xml(c.name)}</text>
 <text x="112" y="267" font-size="17" fill="${light}">${c.bp?'BP '+c.bp+c.bpMark:typeName[c.type]}　產能 ${c.gen}${c.genMark}</text>
 <path fill="${mid}" d="M0 276H224V314H0Z"/>
 <text x="42" y="300" font-size="16">${typeName[c.type]} ${c.rarity}</text>
 <text x="151" y="301" font-size="19" fill="white">${c.trigger?.toUpperCase()||'—'}</text>
 </g></g></svg>`;
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}

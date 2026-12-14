from unittest import TestCase, main

from verify_paired_white_sword import audit, reference_check


class AuditTest(TestCase):
    def setUp(self):
        self.rows = [
            dict(model=m, seat=p, first=f, seed=123, winner=f, reason="normal",
                 decisions=45, steps=90, actions='a'*64, opening='b'*64, final='c'*64)
            for m in ('start','continue-2','mirror') for p in (0,1) for f in (0,1)
        ]

    def test_balanced(self):
        audit(self.rows, [123])

    def test_omitted_or_repeated(self):
        with self.assertRaises(ValueError):
            audit(self.rows[:-1], [123])
        with self.assertRaises(ValueError):
            audit(self.rows[:-1]+[self.rows[0]], [123])

    def test_wrong_mirror(self):
        self.rows[-1]['winner'] ^= 1
        with self.assertRaises(ValueError):
            audit(self.rows, [123])

    def test_mixed_opening(self):
        self.rows[3]['opening'] = 'd'*64
        with self.assertRaises(ValueError):
            audit(self.rows, [123])

    def test_bad_termination(self):
        self.rows[0]['reason'] = 'timeout'
        with self.assertRaises(ValueError):
            audit(self.rows, [123])

    def test_probe_must_match(self):
        old = [dict(r,engine_total=90, gym_steps=45,opening_digest='b'*64) for r in self.rows]
        reference_check(self.rows, old[::-1])
        old[0]['gym_steps'] = 44
        with self.assertRaises(ValueError):
            reference_check(self.rows, old)


if __name__ == '__main__':
    main()

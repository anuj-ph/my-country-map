#!/usr/bin/env python3
"""Rate each month for a visit from climate.csv: 2 best, 1 okay, 0 less good. Writes when.txt.

Every month gets penalty points, the same way for all countries:
  1 point per degree the monthly mean is below 18 C
  1 point per degree it is above 20 C (a mean of 20 is about 25 by day)
  1 point per 25 mm of rain
Then it is compared with the country's own best (lowest) month:
  2 = within 5 points, or within half of the country's own yearly spread if that is less;
      never fewer than 2 or more than 6 months (the lowest win)
  1 = within 12 points
  0 = the rest
No country has its own rule, except Antarctica (ship season).
The numbers were chosen by a grid search over 68 countries against ADVICE below.
Run with --check to print the comparison.
"""
import csv, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
COOL, WARM, MM, BEST, HALF, OKAY = 18, 20, 25, 5, 0.5, 12

# Commonly given best months, from general travel knowledge (not copied from one source).
ADVICE = """
    IN 11 12 1 2
    TH 11 12 1 2
    JP 4 5 10 11
    IS 6 7 8
    KE 6 7 8 9 10 1 2
    PE 5 6 7 8 9
    PH 12 1 2 3 4
    MA 3 4 5 9 10 11
    MV 12 1 2 3 4
    AU 9 10 11 3 4 5
    NP 10 11 3 4
    VN 10 11 12 3 4
    ID 5 6 7 8 9
    LK 12 1 2 3
    KH 11 12 1 2 3
    MM 11 12 1 2
    LA 11 12 1 2
    AE 11 12 1 2 3
    EG 10 11 12 1 2 3 4
    JO 3 4 5 9 10 11
    IL 3 4 5 9 10 11
    TR 4 5 6 9 10
    GR 5 6 9 10
    IT 4 5 6 9 10
    ES 4 5 6 9 10
    PT 4 5 6 9 10
    FR 4 5 6 9 10
    XEN 5 6 7 8 9
    IE 5 6 7 8 9
    NO 6 7 8
    FI 6 7 8
    SE 6 7 8
    DE 5 6 7 8 9
    CH 6 7 8 9
    HR 5 6 9
    ZA 11 12 1 2 3
    TZ 6 7 8 9 10
    NA 5 6 7 8 9 10
    BW 5 6 7 8 9 10
    ZM 5 6 7 8 9 10
    MU 5 6 9 10 11
    SN 11 12 1 2 3
    ET 10 11 12 1 2 3
    RW 6 7 8 9
    BR 5 6 7 8 9 10
    AR 3 4 5 9 10 11
    CL 10 11 12 1 2 3 4
    CO 12 1 2 3 7 8
    EC 6 7 8 9
    MX 11 12 1 2 3 4
    CU 12 1 2 3 4
    CR 12 1 2 3 4
    JM 12 1 2 3 4
    DO 12 1 2 3 4
    US 4 5 6 9 10 11
    CA 6 7 8 9
    NZ 12 1 2 3
    FJ 5 6 7 8 9 10
    CN 4 5 9 10
    KR 4 5 9 10
    TW 10 11 3 4
    MN 6 7 8
    RU 5 6 7 8 9
    UZ 4 5 9 10
    GE 5 6 9 10
    SA 11 12 1 2 3
    IR 3 4 5 9 10 11
    PK 10 11 3 4
"""

def rate(t, r):
    # Where the year hardly changes, rain decides more than temperature
    k = 0.5 if max(t) - min(t) < 8 else 1
    p = [k * (max(0, COOL - a) + max(0, a - WARM)) + b / MM for a, b in zip(t, r)]
    order = sorted(range(12), key=lambda i: p[i])
    low = p[order[0]]
    window = min(BEST, HALF * (max(p) - low))
    out = [0] * 12
    for n, i in enumerate(order):
        if n < 2 or (n < 6 and p[i] <= low + window):
            out[i] = 2
        elif p[i] <= low + OKAY:
            out[i] = 1
    return ''.join(map(str, out))

def load():
    with open(os.path.join(HERE, 'climate.csv'), encoding='utf-8') as f:
        rows = list(csv.reader(f))[1:]
    res = {r[0]: (r[1], rate([float(x) for x in r[2:14]], [int(x) for x in r[14:26]])) for r in rows}
    res['AQ'] = ('ship season', '221000000012')
    return res

if __name__ == '__main__':
    res = load()
    with open(os.path.join(HERE, 'when.txt'), 'w', encoding='utf-8') as f:
        for i in sorted(res):
            f.write('%s|%s|%s|\n' % (i, *res[i]))
    if '--check' in sys.argv:
        tot = []
        for l in ADVICE.split('\n'):
            a = l.split()
            if not a: continue
            want = {int(x) for x in a[1:]}
            d = res[a[0]][1]
            got = {i + 1 for i in range(12) if d[i] == '2'}
            s = 2 * len(got & want) / (len(got) + len(want)); tot.append(s)
            zero = sorted(m for m in want if d[m - 1] == '0')
            print(a[0], d, '%.2f' % s, 'advice', a[1:], 'ADVISED BUT RATED 0: %s' % zero if zero else '')
        print('countries', len(tot), 'mean agreement %.3f' % (sum(tot) / len(tot)))

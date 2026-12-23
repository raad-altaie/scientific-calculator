// Calculator engine: immediate execution with operator precedence and one
// level per open bracket. Every value carries an expression node, so the
// equation line is printed from exactly what was computed.
(function (root) {
    'use strict';

    var PI = Math.PI,
        MAX_DEL = 50,
        MAX_DEL_CHARS = 70000, // total size of what DEL can take back
        MAX_NODES = 60, // a longer expression continues from its subtotal
        MAX_LEVELS = 30, // open brackets
        MAX_PASTE = 500, // characters of a pasted equation
        MAX_LIST = 50, // curves of a list: y = [1, 2, 3]x
        MAX_NUMBERS = 1000, // numbers of a list worked out as one: mean([1...200])
        MAX_TERMS = 10000, // terms of a sum or product: sum(1/k^2, k, 1, x)
        TRACE_TIME = 200, // milliseconds a curve is traced in, finer where there is time
        MAX_PAST = 50, // finished calculations kept in the history
        MAX_PAST_CHARS = 100000, // total size of the history
        MAX_EDIT = 300, // pieces of an equation being edited
        KEY_MAX = 25, // roots, highs and lows of a curve, or crossings of two, marked on a graph; more cannot be told apart
        ANGLE = /^(sin|cos|tan|sec|csc|cot)(-1)?$/, // functions whose result depends on Deg or Rad
        LETTERS = 'ABCDEFGHIJ', // the letters a value is stored in, as A to J of a TI or a Casio
        VAR = /^[A-J]$/,
        VARKEY = /^#[A-J]$/, // the key of a letter: #C puts in C, as the key C clears
        RANK = {
            '=': 0, '+': 1, '–': 1, '×': 2, '÷': 2, 'mod': 2,
            'nCr': 2.5, 'nPr': 2.5, 'gcd': 2.5, 'lcm': 2.5, 'yx': 3, 'x√y': 3, 'logy': 3, 'EE': 3
        },
        SYMBOL = { 'x2': '<sup>2</sup>', 'x3': '<sup>3</sup>', 'x!': '!', '%': '%' },
        NAME = {
            'sin-1': 'sin<sup>-1</sup>', 'cos-1': 'cos<sup>-1</sup>', 'tan-1': 'tan<sup>-1</sup>',
            'sinh-1': 'sinh<sup>-1</sup>', 'cosh-1': 'cosh<sup>-1</sup>', 'tanh-1': 'tanh<sup>-1</sup>',
            'log2': 'log<sub>2</sub>'
        },
        SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹⁻', // superscript digits and minus, in plain text
        SUB = '₀₁₂₃₄₅₆₇₈₉', // subscript digits, for the base of a logarithm
        WORDS = { // function names in pasted text
            'sin': 'sin', 'cos': 'cos', 'tan': 'tan', 'sinh': 'sinh', 'cosh': 'cosh', 'tanh': 'tanh',
            'asin': 'sin-1', 'acos': 'cos-1', 'atan': 'tan-1', 'asinh': 'sinh-1', 'acosh': 'cosh-1', 'atanh': 'tanh-1',
            'arcsin': 'sin-1', 'arccos': 'cos-1', 'arctan': 'tan-1', 'arsinh': 'sinh-1', 'arcosh': 'cosh-1', 'artanh': 'tanh-1',
            'arcsinh': 'sinh-1', 'arccosh': 'cosh-1', 'arctanh': 'tanh-1',
            'ln': 'ln', 'log': 'log', 'sqrt': '√', 'exp': 'ex', 'abs': 'abs',
            'round': 'round', 'floor': 'floor', 'ceil': 'ceil', 'ceiling': 'ceil', 'trunc': 'trunc',
            'sec': 'sec', 'csc': 'csc', 'cosec': 'csc', 'cot': 'cot', 'sign': 'sign', 'sgn': 'sign'
        },
        // in a graph, as Desmos has them: arcsec x as arccos(1/x), arccsc x as arcsin(1/x), arccot x as arccos(x/√(1 + x²)),
        // from 0 to π with no jump at 0. Not asec, acsc or acot, which a graph reads a × sec x, a slider's a
        // and sech, csch and coth as 1 over cosh, sinh and tanh, cbrt as ∛, gamma x as (x – 1)!
        GRAPH_WORDS = { 'arcsec': 'asec', 'arccsc': 'acsc', 'arccot': 'acot', 'sech': 'sech', 'csch': 'csch', 'coth': 'coth',
            'cbrt': 'cbrt', 'gamma': 'gamma', 'erf': 'erf' },
        // in a graph, functions of two or three numbers, how few and how many: nthroot(x, 4), hypot(x, 3), the normal curve
        // of a mean and a deviation, normalpdf(x, 0, 1), what is under it up to x, normalcdf(x, 0, 1), and as Desmos has it,
        // normaldist(0, 1), of x itself; 0 and 1 where they are left out
        GRAPH_ARGS = { 'nthroot': [1, 2], 'hypot': [2, 2], 'normalpdf': [1, 3], 'normalcdf': [1, 3], 'normaldist': [0, 2], 'tdist': [1, 1], 'logbase': [2, 2],
            'mean': [1, 1000], 'median': [1, 1000], 'stdevp': [1, 1000], 'stdev': [1, 1000], 'total': [1, 1000], 'length': [1, 1000] },
        GRAPH_CHANCES = ['binomialdist', 'poissondist'], // a graph's distributions of whole numbers, a dot each (chances)
        // in a graph, what takes a list as its numbers, mean([1, 2, 4]), and what takes points, by name too, distance(A, B)
        LIST_WORDS = /(^|[^a-zA-Z])(mean|median|stdevp|stdev|total|length|min|max)\s*\(/i,
        POINT_WORDS = /(^|[^a-zA-Z])(polygon|segment|vector|circle|midpoint|distance)\s*\(/i,
        PLOT_WORDS = /^(polygon|segment|vector|circle|midpoint|distance|histogram|dotplot|boxplot|theta|d\s*y?\s*\/\s*dx)/i,
        OPS = { // operator characters in pasted text
            '+': '+', '-': '-', '−': '-', '–': '-', '—': '-', '*': '×', '×': '×', '·': '×', '⋅': '×',
            '/': '÷', '÷': '÷', '^': '^', '(': '(', ')': ')', '!': '!', '%': '%', '√': '√'
        },
        LOOKALIKES = { // characters that look like the keys, as pasted text has them, and the key each is
            '∗': '*', '＊': '*', 'ˆ': '^', '＾': '^', '∕': '/', '⁄': '/', '／': '/', '＋': '+', '－': '-', '（': '(', '）': ')'
        },
        LANCZOS = [ // coefficients for the gamma function
            0.99999999999999709182, 57.156235665862923517, -59.597960355475491248, 14.136097974741747174,
            -0.49191381609762019978, 0.33994649984811888699e-4, 0.46523628927048575665e-4,
            -0.98374475304879564677e-4, 0.15808870322491248884e-3, -0.21026444172410488319e-3,
            0.21743961811521264320e-3, -0.16431810653676389022e-3, 0.84418223983852743293e-4,
            -0.26190838401581408670e-4, 0.36899182659531622704e-5
        ],
        // the names a graph's text is read with, the longest first, so sinhx is sinh x and exp is not e × …
        // what listed takes the commas of: these, or mod(…) and the like where tokens reads them as a function
        PAIRED = new RegExp('((' + Object.keys(GRAPH_ARGS).join('|') + '|round|min|max|sum|prod|integral|integrate|[Σ∑∏∫])|(^|[(,;=<>≤≥+\\-−–*×·⋅/÷^|√∛]|\\b(' +
            Object.keys(WORDS).concat(Object.keys(GRAPH_WORDS)).join('|') + '))\\s*(mod|gcd|lcm|ncr|npr))\\s*$', 'i'),
        NAMES = new RegExp('^(' + Object.keys(WORDS).concat(Object.keys(GRAPH_WORDS), Object.keys(GRAPH_ARGS), GRAPH_CHANCES, ['pi', 'e', 'x', 'ncr', 'npr', 'mod', 'gcd', 'lcm', 'min', 'max', 'sum', 'prod', 'integral', 'integrate']).sort(function (a, b) {
            return b.length - a.length;
        }).join('|') + ')', 'i'),
        ZERO = BigInt(0), ONE = BigInt(1), TEN = BigInt(10), // whole numbers of any size, for exact arithmetic
        BAD = {}, // thrown when pasted text is not an expression
        stored = {}, // the value of each letter, A to J: one set for the calculator, the graph and the solver
        marks = null, // printing for editing: computed numbers are put here whole, a mark stands in for each
        MARK = /^\uE000(\d+)\uE001/,
        HEAD = /^(y|[a-df-wz]\s*\(\s*x\s*\))\s*=\s*/i, // before a function of x: y =, f(x) =
        // an angle in degrees, minutes and seconds: 12°30′15″, 12°30'15", 51°30′26″N
        DMS = /^(\d+\.?\d*|\.\d+)\s*°(?:\s*(\d+\.?\d*|\.\d+)\s*['′’](?!['′’]))?(?:\s*(\d+\.?\d*|\.\d+)\s*(?:["″”]|['′’]{2}))?(?:\s*([NSEW])(?![a-zA-Z]))?/,
        UNARY = { // t: how the key is printed, f: how it is computed
            '1/x': { t: 'inv', f: function (x) { return arith('÷', 1, x); } },
            'x2': { t: 'post', f: function (x) { return tidy(arith('×', x, x)); } },
            'x3': { t: 'post', f: function (x) { return tidy(arith('×', arith('×', x, x), x)); } },
            'x!': { t: 'post', f: factorial },
            'ex': { t: 'pow', base: 'e', f: function (x) { return Math.exp(x); } },
            '2x': { t: 'pow', base: '2', f: function (x) { return Math.pow(2, x); } },
            '10x': { t: 'pow', base: '10', f: function (x) { return timesTen(1, x); } },
            '√': { t: 'fn', f: function (x) { return Math.sqrt(x); } },
            '∛': { t: 'fn', index: '3', f: function (x) { return nthRoot(x, 3); } }, // drawn as ³√, the root x√y of 3
            'log': { t: 'fn', f: function (x) { return Math.log10(x); } },
            'ln': { t: 'fn', f: function (x) { return Math.log(x); } },
            'log2': { t: 'fn', f: function (x) { return Math.log2(x); } },
            'sin': { t: 'fn', f: function (x, deg) { return trig(x, deg, sinDeg, Math.sin); } },
            'cos': { t: 'fn', f: function (x, deg) { return trig(x, deg, cosDeg, Math.cos); } },
            'tan': { t: 'fn', f: function (x, deg) { return trig(x, deg, tanDeg, Math.tan); } },
            'sin-1': { t: 'fn', f: function (x, deg) { return fromRad(Math.asin(x), deg); } },
            'cos-1': { t: 'fn', f: function (x, deg) { return fromRad(Math.acos(x), deg); } },
            'tan-1': { t: 'fn', f: function (x, deg) { return fromRad(Math.atan(x), deg); } },
            'sinh': { t: 'fn', f: function (x) { return Math.sinh(x); } },
            'cosh': { t: 'fn', f: function (x) { return Math.cosh(x); } },
            'tanh': { t: 'fn', f: function (x) { return Math.tanh(x); } },
            'sinh-1': { t: 'fn', f: function (x) { return Math.asinh(x); } },
            'cosh-1': { t: 'fn', f: function (x) { return Math.acosh(x); } },
            'tanh-1': { t: 'fn', f: function (x) { return Math.atanh(x); } },
            'abs': { t: 'fn', f: function (x) { return Math.abs(x); } },
            // to a whole number: the nearest, half away from 0 as on paper; the one below, above, or toward 0.
            // Of the number as it reads, so floor(0.7 ÷ 0.1) is 7 however the machine keeps it
            'round': { t: 'fn', f: function (x) { return x < 0 ? 0 - Math.round(-tidy(x)) : Math.round(tidy(x)) + 0; } },
            'floor': { t: 'fn', f: function (x) { return Math.floor(tidy(x)) + 0; } },
            'ceil': { t: 'fn', f: function (x) { return Math.ceil(tidy(x)) + 0; } },
            'trunc': { t: 'fn', f: function (x) { return Math.trunc(tidy(x)) + 0; } },
            // 1 over cos, sin and tan, as typed or pasted: none where what they are of is 0, as sec 90°
            'sec': { t: 'fn', f: function (x, deg) { var c = trig(x, deg, cosDeg, Math.cos); return c ? tidy(1 / c) : NaN; } },
            'csc': { t: 'fn', f: function (x, deg) { var s = trig(x, deg, sinDeg, Math.sin); return s ? tidy(1 / s) : NaN; } },
            'cot': { t: 'fn', f: function (x, deg) { var s = trig(x, deg, sinDeg, Math.sin); return s ? tidy(trig(x, deg, cosDeg, Math.cos) / s) : NaN; } },
            'sign': { t: 'fn', f: function (x) { return Math.sign(tidy(x)) + 0; } }, // -1, 0 or 1
            'erf': { t: 'fn', f: erf } // of a graph
        };

    // ---------- accuracy ---------- //

    // a result within rounding error of a short decimal is that decimal:
    // 1.2100000000000002 is 1.21, 30.000000000000004 is 30
    function tidy(x) {
        var c = +x.toPrecision(12);
        return Math.abs(c - x) <= Math.abs(x) * 4.5e-16 ? c : x;
    }

    // the error function, 2/√π × the area under e^(–t²) from 0 to x, by its series, whose terms are all of one sign
    function erf(x) {
        var t = Math.abs(x), sum = t, k = 0;
        if (t > 6) return Math.sign(x);
        while (t > sum * 1e-17) {
            t *= 2 * x * x / (2 * ++k + 1);
            sum += t;
        }
        return Math.sign(x) * Math.min(1, 2 / Math.sqrt(PI) * Math.exp(-x * x) * sum);
    }

    // ---------- exact + – × ÷ ---------- //

    // The machine stores 0.1 only approximately, so its own arithmetic says
    // 0.1 + 0.2 – 0.3 is 5.55e-17. Here the four operations are worked out
    // exactly, on fractions of whole numbers, and rounded once at the end.

    // a number as a fraction [top, bottom]. A number of up to 15 digits is the
    // decimal it shows (0.1 is one tenth); a longer one, like 1 ÷ 3, is exactly
    // the value the machine holds, so those results stay as they always were
    function fraction(x) {
        var m = /^(-?)(\d+)\.?(\d*)(?:e([+-]\d+))?$/.exec(String(x)), e, n, view, hi;
        if ((m[2] + m[3]).replace(/^0+|0+$/g, '').length <= 15) {
            e = (+m[4] || 0) - m[3].length;
            n = BigInt(m[1] + m[2] + m[3]);
            return e < 0 ? [n, TEN ** BigInt(-e)] : [n * TEN ** BigInt(e), ONE];
        }
        view = new DataView(new ArrayBuffer(8)); // the 64 bits of the number
        view.setFloat64(0, x);
        hi = view.getUint32(0);
        e = (hi >>> 20) & 0x7ff;
        n = (BigInt(hi & 0xfffff) << BigInt(32)) | BigInt(view.getUint32(4));
        if (e) n |= ONE << BigInt(52); else e = 1;
        if (x < 0) n = -n;
        e -= 1075;
        return e < 0 ? [n, ONE << BigInt(-e)] : [n << BigInt(e), ONE];
    }

    // the number nearest to top ÷ bottom, a tie going to the even neighbour as
    // the machine does; null when it is too small or large to round here
    function nearest(n, d) {
        var neg = n < ZERO, lead, shift, q, x;
        if (n === ZERO) return 0;
        if (neg) n = -n;
        lead = n.toString(2).length - d.toString(2).length; // the result is about 2^lead
        if (lead < -1020 || lead > 1030) return null;
        shift = 64 - lead; // 64 or 65 bits of the result, more than a number keeps
        if (shift > 0) n <<= BigInt(shift); else d <<= BigInt(-shift);
        q = n / d;
        if (n % d) q |= ONE; // remembers that something was cut off
        x = Number(q); // rounds to the 53 bits a number keeps
        for (; shift > 1000; shift -= 1000) x *= Math.pow(2, -1000);
        x *= Math.pow(2, -shift);
        return neg ? -x : x;
    }

    function arith(op, a, b) {
        var x, y, n, d, r = null;
        if (isFinite(a) && isFinite(b) && (op !== '÷' || b)) {
            x = fraction(a);
            y = fraction(b);
            if (op === '×') {
                n = x[0] * y[0];
                d = x[1] * y[1];
            } else if (op === '÷') {
                n = x[0] * y[1];
                d = x[1] * y[0];
                if (d < ZERO) {
                    n = -n;
                    d = -d;
                }
            } else {
                n = x[0] * y[1] + (op === '+' ? y[0] : -y[0]) * x[1];
                d = x[1] * y[1];
            }
            r = nearest(n, d);
        }
        // out of range, or a division by zero: the machine's own answer
        return r !== null ? r : op === '+' ? a + b : op === '–' ? a - b : op === '×' ? a * b : a / b;
    }

    // sine, cosine and tangent of degrees. The angle is brought into 0..45
    // without rounding, so sin 180 is 0 and cos 60 is 0.5, not nearly so
    function sinDeg(x) {
        var sign = 1, r = x % 360;
        if (r < 0) {
            r = -r;
            sign = -1;
        }
        if (r > 180) {
            r = 360 - r;
            sign = -sign;
        }
        if (r > 90) r = 180 - r;
        if (r === 30) return sign * 0.5;
        return sign * (r > 45 ? Math.cos((90 - r) * PI / 180) : Math.sin(r * PI / 180)) || 0;
    }

    function cosDeg(x) {
        var sign = 1, r = Math.abs(x) % 360;
        if (r > 180) r = 360 - r;
        if (r > 90) {
            r = 180 - r;
            sign = -1;
        }
        if (r === 60) return sign * 0.5;
        return sign * (r > 45 ? Math.sin((90 - r) * PI / 180) : Math.cos(r * PI / 180)) || 0;
    }

    function tanDeg(x) {
        var sign = 1, r = x % 180;
        if (r < 0) {
            r = -r;
            sign = -1;
        }
        if (r > 90) {
            r = 180 - r;
            sign = -sign;
        }
        if (r === 90) return NaN; // no tangent at 90, 270, ...
        if (r === 45) return sign;
        return sign * (r > 45 ? 1 / Math.tan((90 - r) * PI / 180) : Math.tan(r * PI / 180)) || 0;
    }

    // The unit of an angle, deg: Rad (0 or false), Deg (1 or true) or Grad (2),
    // 400 to a full turn. Gradians are worked out as degrees, so sin 100 is 1.
    // Radians that are a whole number of degrees within rounding (π ÷ 6, 2 × π)
    // are computed as those degrees, so they give the same exact results
    function trig(x, deg, inDegrees, inRadians) {
        var d = deg ? x : x * 180 / PI, n = Math.round(d);
        if (deg === 2) return inDegrees(x % 400 * 9 / 10);
        if (deg) return inDegrees(x);
        return Math.abs(d) <= 1e6 && Math.abs(d - n) <= 1e-15 * Math.max(1, Math.abs(d)) ? inDegrees(n) : inRadians(x);
    }

    function fromRad(x, deg) {
        return deg === 2 ? tidy(x * 200 / PI) : deg ? tidy(x * 180 / PI) : x;
    }

    // gamma function, Lanczos approximation (g = 607/128, 15 terms); checked
    // against exact values to about 15 digits over the whole factorial range
    function gamma(z) {
        var x, t, i, half;
        if (z < 0.5) return PI / (Math.sin(PI * z) * gamma(1 - z)); // reflection
        z -= 1;
        x = LANCZOS[0];
        for (i = 1; i < LANCZOS.length; i++) x += LANCZOS[i] / (z + i);
        t = z + 607 / 128 + 0.5;
        half = Math.pow(t, (z + 0.5) / 2); // in two steps, so large factorials do not overflow early
        return Math.sqrt(2 * PI) * half * Math.exp(-t) * half * x;
    }

    // whole numbers are multiplied out; anything else is gamma(n + 1)
    function factorial(n) {
        var res = 1;
        if (Math.floor(n) !== n) return gamma(n + 1);
        if (n < 0 || n > 170) return NaN;
        while (n > 1) res *= n--;
        return res;
    }

    // the ways to take r of n things, in order (nPr) or not (nCr); whole
    // numbers 0 ≤ r ≤ n only. Worked out exactly, step by step: nCr stays a
    // whole number at every step. nCr ≥ 2^k with k = min(r, n − r), and
    // nPr ≥ r!, so a long loop is never needed to know a result is too large
    function choose(n, r, ordered) {
        var k, res = ONE, i;
        if (!Number.isInteger(n) || !Number.isInteger(r) || r < 0 || r > n) return NaN;
        k = ordered ? r : Math.min(r, n - r);
        if (k > (ordered ? 170 : 1024)) return Infinity;
        for (i = 0; i < k; i++) {
            res *= BigInt(n) - BigInt(i);
            if (!ordered) res /= BigInt(i + 1);
        }
        return Number(res);
    }

    // what is left of a after taking away whole b's: the sign of b, as in
    // mathematics (-7 mod 3 is 2). Exact, on the fractions: 0.3 mod 0.1 is 0
    function mod(a, b) {
        var x, y, n, d, q, r;
        if (!b || !isFinite(a) || !isFinite(b)) return NaN;
        x = fraction(a);
        y = fraction(b);
        n = x[0] * y[1]; // a ÷ b = n ÷ d
        d = x[1] * y[0];
        if (d < ZERO) {
            n = -n;
            d = -d;
        }
        q = n / d; // cut toward 0, then down
        if (n % d !== ZERO && n < ZERO) q -= ONE;
        r = nearest(x[0] * y[1] - q * y[0] * x[1], x[1] * y[1]);
        return r === null ? NaN : r;
    }

    // the greatest common divisor and the least common multiple of two whole numbers
    function divisor(a, b) {
        var x, y, t;
        if (!Number.isInteger(a) || !Number.isInteger(b)) return NaN;
        x = BigInt(Math.abs(a));
        y = BigInt(Math.abs(b));
        while (y) {
            t = x % y;
            x = y;
            y = t;
        }
        return x;
    }

    function gcd(a, b) {
        var g = divisor(a, b);
        return typeof g === 'bigint' ? Number(g) : g;
    }

    function lcm(a, b) {
        var g = divisor(a, b);
        if (typeof g !== 'bigint') return g;
        return g ? Number(BigInt(Math.abs(a)) / g * BigInt(Math.abs(b))) : 0;
    }

    // the n-th root of a; odd roots of negative numbers are real (³√-8 is -2)
    function nthRoot(a, n) {
        if (!n) return NaN;
        if (n < 0) return 1 / nthRoot(a, -n);
        if (a < 0) {
            if (n % 2 === 1) return -nthRoot(-a, n);
            return Number.isInteger(1 / n) ? tidy(Math.pow(a, 1 / n)) : NaN; // the 0.5th root is the square
        }
        return n === 2 ? Math.sqrt(a) : n === 3 ? Math.cbrt(a) : tidy(Math.pow(a, 1 / n));
    }

    // a × 10^b; a whole power only moves the decimal point, which is exact
    function timesTen(a, b) {
        var s = String(a);
        return Math.floor(b) === b && Math.abs(b) < 400 && s.indexOf('e') < 0 ? Number(s + 'e' + b) : a * Math.pow(10, b);
    }

    // the logarithm of a to base b: 8 logy 2 = 3. A power of the base gives its
    // whole exponent, as 243 logy 3 = 5, not 4.999999999999999
    function logBase(a, b) {
        var r, n;
        if (!(a > 0) || !(b > 0) || b === 1) return NaN;
        r = b === 10 ? Math.log10(a) : b === 2 ? Math.log2(a) : Math.log(a) / Math.log(b);
        n = Math.round(r);
        return Math.abs(r - n) < 1e-9 && Math.pow(b, n) === a ? n : tidy(r);
    }

    function binary(op, a, b) {
        switch (op) {
            case '+':
            case '–':
            case '×':
            case '÷': return arith(op, a, b);
            case 'yx': return tidy(Math.pow(a, b));
            case 'x√y': return nthRoot(a, b);
            case 'logy': return logBase(a, b);
            case 'EE': return timesTen(a, b);
            case 'nCr': return choose(a, b, false);
            case 'nPr': return choose(a, b, true);
            case 'mod': return mod(a, b);
            case 'gcd': return gcd(a, b);
            case 'lcm': return lcm(a, b);
            case 'min': return Math.min(a, b);
            case 'max': return Math.max(a, b);
        }
    }

    // fn: the function a tan-first key opened this level for, worked out on it when it closes
    function newLevel(fn) {
        var lvl = { stack: [], rep: null }; // rep: last operator and operand, for repeating '='
        if (fn) lvl.fn = fn;
        return lvl;
    }

    // keys that go before their number when functions come first: tan 45 ), not 45 tan.
    // x², x!, 1/x and % stay after it, as on other calculators
    function opens(key) {
        return !!UNARY[key] && (UNARY[key].t === 'fn' || UNARY[key].t === 'pow');
    }

    // 1/x, x², x³ and x! with no number of their own yet go first as well: 1/x 4 is 1/(4,
    // x² 4 is 4², rather than work on the 0 shown
    function leads(key, entry) {
        return opens(key) || (/^(1\/x|x[23!]|%)$/.test(key) && entry === 'fresh');
    }

    // a percent of an operand. After + or – it is a share of the number before, top:
    // 200 + 10% adds 20. Anywhere else it is a hundredth: 500 × 8% is 500 × 0.08
    function percent(arg, top) {
        var cur = arith('÷', arg.val, 100),
            val = top && RANK[top.op] === 1 ? arith('÷', arith('×', top.val, arg.val), 100) : cur,
            node = bounded({ t: 'post', op: '%', arg: arg.node }, val);
        if (node.t === 'post' && val !== cur) node.share = true; // not a hundredth
        return { val: val, node: node };
    }

    // a function that went before its number worked out as its bracket closes; outer is the
    // stack the bracket is in, for a % that is a share of the number before it
    function closed(lvl, arg, deg, outer) {
        return lvl.fn === '%' ? percent(arg, outer[outer.length - 1]) : applied(lvl.fn, arg, deg);
    }

    // a function key worked out on an operand, its value and node; the functions of
    // an angle remember the unit, for the history. Of an error it is an error, as
    // when = closes tan(ln(0 and sin of degrees would make 0 of it
    function applied(key, arg, deg) {
        var val = isFinite(arg.val) ? UNARY[key].f(arg.val, deg) : NaN, node = bounded(unaryNode(key, arg.node), val);
        if (ANGLE.test(key) && node.t === 'fn') node.deg = deg === 2 ? 2 : deg ? 1 : 0; // short, as DEL keeps many copies
        return { val: val, node: node };
    }

    // typed numbers keep their digits as entered, computed ones are shortened when printed
    function num(v, typed) {
        return { t: 'num', v: typed ? v.replace(/\.$/, '').replace(/^-0$/, '0') : String(+v), typed: !!typed };
    }

    function size(n) {
        return n ? 1 + size(n.arg) + size(n.l) + size(n.r) : 0;
    }

    // keeps a very long expression small: it is replaced by its value
    function bounded(node, val) {
        return isFinite(val) && size(node) > MAX_NODES ? num(val) : node;
    }

    function unaryNode(key, arg) {
        var u = UNARY[key];
        if (u.index) return { t: 'bin', op: 'x√y', l: arg, r: num(u.index, true) };
        return u.t === 'fn' ? { t: 'fn', name: key, arg: arg } :
            u.t === 'post' ? { t: 'post', op: key, arg: arg } :
                u.t === 'inv' ? { t: 'inv', arg: arg } : { t: 'pow', base: u.base, arg: arg };
    }

    // feeds an operand and the next operator into a level's stack; everything of
    // the same or higher rank is computed, values and nodes together
    function reduce(st, key, val, node) {
        var top = st[st.length - 1], e;
        if (RANK[key] <= RANK[top.op]) {
            e = binary(top.op, top.val, val);
            top = st[st.length - 1] = {
                val: e,
                op: key,
                node: bounded({ t: 'bin', op: top.op, l: top.node, r: node }, e)
            };
        }
        if (RANK[key] > RANK[top.op]) {
            st.push({ val: val, op: key, node: node });
        } else if (st.length > 1 && RANK[key] <= RANK[st[st.length - 2].op]) {
            e = st.pop();
            return reduce(st, key, e.val, e.node);
        }
        return st[st.length - 1];
    }

    // ---------- printing ---------- //

    // computed numbers print with 13 significant digits, whole numbers in full
    function short(v) {
        var n = +v, a = Math.abs(n);
        if (!isFinite(n) || !a) return String(n);
        if (a >= 1e16 || a < 1e-6) { // exponent form, like the display
            return n.toPrecision(13).replace(/(\.\d*?)0+(e|$)/, '$1$2').replace(/\.(e|$)/, '$1');
        }
        return String(+n.toPrecision(Math.max(13, String(Math.floor(a)).length + 2)));
    }

    function text(n) {
        if (n.typed) return n.v;
        if (!marks) return short(n.v);
        marks.push(String(+n.v)); // whole, so editing does not round it
        return '' + (marks.length - 1) + '';
    }

    function isAtom(n) {
        return n.t === 'const' || n.t === 'fn' || n.t === 'group' || n.t === 'open' ||
            (n.t === 'num' && !/^-|e/.test(n.typed ? n.v : short(n.v)));
    }

    function wrap(n) {
        return isAtom(n) ? show(n) : '(' + show(n) + ')';
    }

    // superscript characters stand in for the tags: the line is printed as text
    function tags(s) {
        return s.replace(/<sub>2<\/sub>/g, '₂').replace(/<sup>(-?\d+)<\/sup>/g, function (m, d) {
            return d.replace(/./g, function (c) { return SUPER.charAt('0123456789-'.indexOf(c)); });
        });
    }

    function radical(n) {
        var index = n.r ? show(n.r) : 'x',
            root = n.l.t === 'fn' && n.l.name === '√' || n.l.op === 'x√y', // a root of a root: ⁸⁶√(√(99)), not ⁸⁶√√(99)
            under = root ? '(' + show(n.l) + ')' : wrap(n.l);
        if (!n.r) return 'ˣ√' + under;
        return /^-?\d+$/.test(index) ? tags('<sup>' + index + '</sup>') + '√' + under :
            wrap(n.l) + '^(1/' + (n.r.t === 'group' ? show(n.r) : wrap(n.r)) + ')';
    }

    // a logarithm to any base, its base below: log₂(8). As text, a whole base is
    // written in subscript digits; any other, or one still awaited, goes after
    // the number as the key is pressed: 8 logᵧ 2.5, so the text reads back in
    function logarithm(n) {
        var arg = n.l.t === 'group' ? n.l.arg : n.l, base;
        base = n.r && n.r.t === 'num' && (n.r.typed || !marks) ? text(n.r) : '';
        if (/^\d+$/.test(base)) {
            return 'log' + base.replace(/\d/g, function (d) { return SUB.charAt(d); }) + '(' + show(arg) + ')';
        }
        return wrap(n.l) + ' logᵧ' + (n.r ? ' ' + wrap(n.r) : '');
    }

    // a division drawn as a fraction; the parts need no brackets of their own.
    // An empty bottom is the part still to be entered
    function stack(top, bottom) {
        return '<span class="calc-fr"><span>' + top + '</span>' +
            (bottom ? '<span>' + bottom + '</span>' : '<span class="calc-fr-empty"></span>') + '</span>';
    }

    // how a function opened before its number starts: tan(, √(, e^(
    function opener(key) {
        var u = UNARY[key];
        if (u.t === 'pow') return u.base + '^';
        if (key === '1/x') return '1/';
        return tags(NAME[key] || key);
    }

    // a calculation as text, as it would be typed or pasted: tan(45), ³√8, 2^10, log₂(8). The
    // editor reads it as its tree and draws it; the clipboard takes it as it is
    function show(n) {
        var l, r;
        switch (n.t) {
            case 'num': return text(n);
            case 'const': return n.name;
            case 'neg': return '-' + (n.arg.t === 'post' ? show(n.arg) : wrap(n.arg));
            case 'fn':
                return tags(NAME[n.name] || n.name) + '(' + show(n.arg.t === 'group' ? n.arg.arg : n.arg) + ')';
            case 'post': return wrap(n.arg) + tags(SYMBOL[n.op]);
            case 'inv': return '1/' + wrap(n.arg);
            case 'pow': return n.base + '^' + wrap(n.arg);
            case 'group': return '(' + show(n.arg) + ')';
            case 'open': // bracket still open
                if (n.fn && (n.fn === '%' || UNARY[n.fn].t === 'post')) { // (4 + 1)², or ( while empty
                    return '(' + (n.arg ? show(n.arg) + ')' + tags(SYMBOL[n.fn]) : '');
                }
                return (n.fn ? opener(n.fn) : '') + '(' + (n.arg ? show(n.arg) : '');
        }
        // binary; n.r is missing while the second operand is still awaited
        if (n.op === 'x√y') return radical(n);
        if (n.op === 'logy') return logarithm(n);
        if (n.op === 'yx') return wrap(n.l) + '^' + (n.r ? wrap(n.r) : '');
        if (n.op === 'EE') return wrap(n.l) + 'ᴇ' + (n.r ? (n.r.t === 'num' ? text(n.r) : wrap(n.r)) : '');
        l = rank(n.l) < RANK[n.op] ? '(' + show(n.l) + ')' : show(n.l);
        if (!n.r) return l + ' ' + n.op;
        r = rank(n.r) <= RANK[n.op] ? '(' + show(n.r) + ')' : show(n.r);
        return l + ' ' + n.op + ' ' + r;
    }

    // how tightly a node holds together when it stands next to an operator;
    // 1/x reads as a division, so 8 ÷ (1/2) keeps its brackets
    function rank(n) {
        return n.t === 'bin' ? RANK[n.op] : n.t === 'inv' ? RANK['÷'] : 9;
    }

    // ---------- pasted text ---------- //

    // numbers written with separators: 1,234.5, 1.234,5 and 1 234,5 are all 1234.5.
    // A lone comma is a decimal mark (1,5) unless it splits groups of three (1,234);
    // a space, a thin or a no-break one as well, only splits groups of three (1 234, not 5 3).
    // comma: the decimal mark in use is a comma, so 1.234 is 1234 and 1,234 is 1.234.
    // The commas between the numbers of min, max, sum and the like are ;, as max(1,5) is of 1 and 5, unless comma
    function separators(s, comma) {
        s = lookalikes(s); // max（1,5） read as max(1,5) before its comma is
        if (!comma) s = listed(s);
        s = s.replace(/(^|[^\d.,])([1-9]\d{0,2}(?:[ \u00A0\u2009\u202F]\d{3})+)(?!\d)/g, function (all, before, n) {
            return before + n.replace(/\D/g, '');
        });
        return s.replace(/\d[\d.,]*\d/g, function (n) {
            var c = n.lastIndexOf(','), d = n.lastIndexOf('.');
            if (c < 0) return (comma ? /^[1-9]\d{0,2}(\.\d{3})+$/ : /^[1-9]\d{0,2}(\.\d{3}){2,}$/).test(n) ? n.replace(/\./g, '') : n;
            if (d < 0) return (comma ? /^[1-9]\d{0,2}(,\d{3}){2,}$/ : /^[1-9]\d{0,2}(,\d{3})+$/).test(n) ? n.replace(/,/g, '') : n.replace(',', '.');
            return c > d ? n.replace(/\./g, '').replace(/,/g, '.') : n.replace(/,/g, '');
        });
    }

    // the look-alikes of a page, a PDF or a chat read as the keys: ∗ and ＊ as *, ˆ and ＾ as ^, ∕ ⁄ and ／ as /,
    // and the wide signs and brackets of Chinese and Japanese as their own
    function lookalikes(s) {
        return s.replace(/[∗＊ˆ＾∕⁄／＋－（）]/g, function (ch) { return LOOKALIKES[ch]; });
    }

    // s with ; for each comma between the numbers of min(…), max(…), sum(…), prod(…) and integral(…), and of mod(…),
    // gcd(…), lcm(…), nCr(…) and nPr(…) where they are not between two numbers, x mod (3): at the start, after an
    // operator, a bar, a root or a function, |mod(x, 3) – 1|, sin mod(x, 3), as tokens reads them
    function listed(s) {
        var open = [], out = '', k, c, of = PAIRED;
        if (!/(nthroot|hypot|normal(pdf|cdf|dist)|mean|median|stdevp?|total|length|round|min|max|sum|prod|integral|integrate|mod|gcd|lcm|ncr|npr|[Σ∑∏∫])\s*\(/i.test(s)) return s;
        for (k = 0; k < s.length; k++) {
            c = s.charAt(k);
            if (c === '(') open.push(of.test(s.slice(0, k)));
            if (c === ')') open.pop();
            out += c === ',' && open[open.length - 1] ? ';' : c;
        }
        return out;
    }

    // money is read as its number: $1,200, 45.99 €, US$ 5 and 5 USD. A currency is its
    // sign, with the capitals before it, or three capitals that name no function
    function money(s) {
        return s.replace(/[A-Z]{0,3}\p{Sc}/gu, ' ').replace(/(^|[^a-zA-Z])([A-Z]{3})(?![a-zA-Z])/g, function (all, before, code) {
            return WORDS.hasOwnProperty(code.toLowerCase()) || /^(MOD|GCD|LCM|NCR|NPR)$/.test(code) ? all : before + ' ';
        });
    }

    // true for a token an operator can follow: a number, π, a closing bracket, x², 5!
    function operand(t) {
        return !!t && (t.t === 'num' || t.t === 'const' || t.t === 'sup' || (t.t === 'op' && /^[)!%]$/.test(t.v)));
    }

    // A letter of A to J at the start of the text, the value stored in it; null where its letters
    // are a word: ABS, Cos, Exp, or a word of no letters stored, Ans. In a graph a letter is one at a
    // time, AX is A × x; one that names a function of another box is that function: F(2), as f(2).
    // E is one too: 2E is 2 × E, and only 2E3 is 2 × 10³
    function letterAt(s, variable, defs) {
        var word = /^[a-zA-Z]+/.exec(s), name;
        if (!word || !VAR.test(s.charAt(0))) return null;
        if (variable) {
            name = NAMES.exec(s);
            if (name && name[0].length > 1) return null;
            if (defs && /^.\s*['′’″]*\s*\(/.test(s) && defs.hasOwnProperty(s.charAt(0).toLowerCase())) return null;
        } else if (!/^[A-J]+$/.test(word[0]) || (word[0].length > 1 && (name = NAMES.exec(word[0])) && name[0].length === word[0].length)) {
            return null; // GCD is gcd, not G × C × D
        }
        return [s.charAt(0)];
    }

    // the letters A to J a text of a box uses, as the box reads it, in the order they come: Ax^2 + B
    // is A, B; Abs and Ans are words. Each side of an equation, and each part between braces, on its own
    function lettersOf(text) {
        var out = [];
        String(text).split(/[=<>≤≥,;:{}\[\]|]/).forEach(function (part) {
            (tokens(part.trim(), null, 1) || []).forEach(function (t) {
                if (t.t === 'const' && VAR.test(t.v) && out.indexOf(t.v) < 0) out.push(t.v);
            });
        });
        return out;
    }

    // the pieces of an expression in text. table: the numbers that marks
    // stand for, when the text was printed for editing. variable: x is the
    // variable of a graph, not ×, and letters may run together: 2xsinx; any
    // other letter but e and y is a number of its own, set by a slider: a in ax² + b. defs: the
    // functions of other boxes by their names, f of f(x) = x^2: f(2x) and its slope f′(x) are of
    // it, and a name whose function is not made yet (null) makes the text none for now
    function tokens(s, table, variable, defs, shutFirst) {
        var out = [], bars = 0, whole = s, both = false, m, c, prev, word;
        s = lookalikes(s);
        while (s) {
            c = s.charAt(0);
            prev = out[out.length - 1];
            if ((m = /^\s+/.exec(s))) {
                // skipped
            } else if (table && (m = MARK.exec(s))) {
                out.push({ t: 'num', v: table[m[1]], whole: true });
            } else if ((m = DMS.exec(s))) { // in degrees: sin, cos and tan of it are worked out in Deg
                out.push({ t: 'num', v: String((/[SW]/.test(m[4]) ? -1 : 1) * (+m[1] + (m[2] || 0) / 60 + (m[3] || 0) / 3600)),
                    whole: true, angle: true });
            } else if ((m = /^(\d+\.?\d*|\.\d+)/.exec(s))) {
                out.push({ t: 'num', v: m[0] });
            } else if (prev && (prev.t === 'num' || prev.v === ')') &&
                    (m = /^(ᴇ(?=\s*$|[+\-–−]?[\d.(a-zA-Z√∛π])|E(?=[+\-–−]?[\d.])|e(?=[+\-–−]?\d))/.exec(s))) {
                out.push({ t: 'op', v: 'EE', c: 'ᴇ' }); // 5E3, 1.5e-7, 2ᴇ(3!); 2E alone is 2 × E
            } else if ((m = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/.exec(s))) {
                out.push({ t: 'sup', v: m[0].replace(/./g, function (ch) { return '0123456789-'.charAt(SUPER.indexOf(ch)); }) });
            } else if (c === 'ˣ') {
                out.push({ t: 'sup', v: 'x' }); // root still waiting for its index
                m = [c];
            } else if (c === '∛') {
                out.push({ t: 'sup', v: '3' }, { t: 'op', v: '√' });
                m = [c];
            } else if ((m = /^log([₀₁₂₃₄₅₆₇₈₉]+|ᵧ)/.exec(s))) {
                if (m[1] === '₂') out.push({ t: 'fn', v: 'log2' });
                else if (m[1] !== 'ᵧ') out.push({ t: 'fn', v: 'logy', b: m[1].replace(/./g, function (d) { return SUB.indexOf(d); }) });
                else if (operand(prev)) out.push({ t: 'op', v: 'logy', c: 'logᵧ' }); // 8 logᵧ 2
                else out.push({ t: 'fn', v: 'logy', b: null }); // logᵧ(8), its base still awaited
            } else if ((m = (variable ? /^log(₂|2(?=\s*\(|\s+(?:[\da-zA-Zπθτ√∛|.]|[-−–](?!\s)))|10(?=\s*\(|\s+(?:[\da-zA-Zπθτ√∛|.]|[-−–](?!\s))))/i : /^log(₂|2(?=\s*\()|10(?=\s*\())/i).exec(s))) {
                // log2(8), and in a graph log2 x and log2 8 as well, of base 2 as log_2 x is, not log(2) × x; not log2x, which is log(2x)
                out.push({ t: 'fn', v: m[1] === '10' ? 'log' : 'log2' });
            } else if ((m = /^log_\{?\s*(\d+\.?\d*|\.\d+)\s*\}?/i.exec(s))) { // log_5(x) or log_{5}(x), as typed with no subscripts
                out.push(m[1] === '2' ? { t: 'fn', v: 'log2' } : m[1] === '10' ? { t: 'fn', v: 'log' } : { t: 'fn', v: 'logy', b: m[1] });
            } else if ((m = letterAt(s, variable, defs))) { // A to J, each its stored value: 2A, AB is A × B
                out.push({ t: 'const', v: m[0] });
            } else if ((m = (variable ? NAMES : /^[a-zA-Z]+/).exec(s))) {
                word = m[0].toLowerCase();
                if (variable && /^(mod|gcd|lcm|ncr|npr)$/.test(word) && !operand(prev) && /^\s*\(/.test(s.slice(m[0].length))) {
                    out.push({ t: 'fn', v: 'pair', op: { mod: 'mod', gcd: 'gcd', lcm: 'lcm', ncr: 'nCr', npr: 'nPr' }[word] }); // mod(x, 3), as Desmos writes it
                } else if (WORDS.hasOwnProperty(word)) out.push({ t: 'fn', v: WORDS[word] });
                else if (variable && GRAPH_WORDS.hasOwnProperty(word)) out.push({ t: 'fn', v: GRAPH_WORDS[word] });
                else if (variable && GRAPH_ARGS.hasOwnProperty(word)) out.push({ t: 'fn', v: 'args', name: word });
                else if (word === 'pi') out.push({ t: 'const', v: 'π' });
                else if (word === 'e') out.push({ t: 'const', v: 'e' });
                else if (word === 'x') out.push(variable ? { t: 'const', v: 'x' } : { t: 'op', v: '×', c: '×' });
                else if (word === 'ncr' || word === 'npr') out.push({ t: 'op', v: word === 'ncr' ? 'nCr' : 'nPr' });
                else if (word === 'mod' || word === 'gcd' || word === 'lcm') out.push({ t: 'op', v: word, c: word });
                else if (variable && (word === 'min' || word === 'max' || word === 'sum' || word === 'prod')) out.push({ t: 'fn', v: word });
                else if (variable && (word === 'integral' || word === 'integrate')) out.push({ t: 'fn', v: 'int' });
                else return null;
            } else if (variable && defs && (m = /^([a-df-wzA-DF-WZ])\s*(['′’″]*)\s*(?=\()/.exec(s)) &&
                    defs.hasOwnProperty(m[1].toLowerCase())) {
                word = defs[m[1].toLowerCase()];
                if (!word) return null;
                out.push({ t: 'fn', v: 'call', of: derived(word, m[2].replace(/″/g, "''").length) });
            } else if (variable === 2 && (m = /^[yY]/.exec(s))) { // the other variable, of an equation
                out.push({ t: 'const', v: 'y' });
            } else if (variable && (m = /^[a-df-wzA-DF-WZ]/.exec(s))) {
                out.push({ t: 'const', v: m[0].toLowerCase(), p: true });
            } else if (c === 'π') {
                out.push({ t: 'const', v: 'π' });
                m = [c];
            } else if (variable && c === 'τ') { // τ, a whole turn, 2π
                out.push({ t: 'const', v: 'τ' });
                m = [c];
            } else if (variable && (m = /^[Σ∑∏∫](?=\s*\()/.exec(s))) { // Σ(k^2, k, 1, 10)
                out.push({ t: 'fn', v: c === '∫' ? 'int' : c === '∏' ? 'prod' : 'sum' });
            } else if (variable && c === ';') { // between the numbers of min and max
                out.push({ t: 'op', v: ';' });
                m = [c];
            } else if (variable && c === '|') {
                // |x - 2| as abs(x - 2): a bar after a value closes the last one open, |x - |x||; but where a value
                // follows it as well, it opens one, |2|x| – 3|, unless that leaves bars open: |a|x is |a| × x
                if (bars && operand(prev) && /^\s*[\w(√∛πτθ.]/.test(s.slice(1))) both = true;
                if (bars && operand(prev) && (shutFirst || !/^\s*[\w(√∛πτθ.]/.test(s.slice(1)))) {
                    out.push({ t: 'op', v: ')', c: ')' });
                    bars--;
                } else {
                    out.push({ t: 'fn', v: 'abs' }, { t: 'op', v: '(', c: '(' });
                    bars++;
                }
                m = [c];
            } else if (variable && c === ',') { // a comma left between numbers, as ; is: mod(x, 3) where a comma is the decimal
                out.push({ t: 'op', v: ';' });
                m = [c];
            } else if ((m = /^\*\*/.exec(s))) {
                out.push({ t: 'op', v: '^' });
            } else if (OPS.hasOwnProperty(c)) {
                out.push({ t: 'op', v: OPS[c], c: c }); // c: as written, so editing shows it the same
                m = [c];
            } else {
                return null;
            }
            s = s.slice(m[0].length);
        }
        // in a graph a function with no brackets takes all that is multiplied after it, as maths is written
        // and Desmos reads it: sin 2x is sin(2x), not sin(2) × x as the keys of the calculator would have it
        if (bars && both && !shutFirst) return tokens(whole, table, variable, defs, true);
        if (variable) out.forEach(function (t) { if (t.t === 'fn' || t.v === '^') t.run = true; });
        bind(out);
        return out;
    }

    // The letter of each sum, product and integral in toks marked bound where it is of it, k of sum(k^2, k, 1, 10):
    // it is not a slider's. Its letter comes after the first ; in its brackets
    function bind(toks) {
        toks.forEach(function (t, k) {
            var depth = 0, j, letter = null, end;
            if (t.t !== 'fn' || !/^(sum|prod|int)$/.test(t.v) || !toks[k + 1] || toks[k + 1].v !== '(') return;
            for (j = k + 1; j < toks.length; j++) {
                if (toks[j].v === '(' && toks[j].t === 'op') depth++;
                if (toks[j].v === ')' && toks[j].t === 'op' && !--depth) break;
                if (depth === 1 && toks[j].v === ';' && !letter) letter = toks[j + 1] || null;
            }
            end = j;
            if (!letter || !letter.p) return;
            for (j = k + 1; j < end; j++) if (toks[j].p && toks[j].v === letter.v) toks[j].bound = true;
        });
    }

    // true if a number in n was written in degrees: 30°, 12°30′
    function angled(n) {
        return !!n && (!!n.angle || angled(n.arg) || angled(n.l) || angled(n.r));
    }

    // true for a text that is one angle in degrees, minutes and seconds alone: 12°30′15″, -12°30′
    function angleAlone(s) {
        var t = tokens(separators(String(s).trim()));
        return !!t && (t.length === 1 ? !!t[0].angle : t.length === 2 && t[0].v === '-' && !!t[1].angle);
    }

    // false if the pasted text stops inside n
    function whole(n) {
        return !n ? false : n.t === 'group' ? !n.open : n.t === 'bin' ? whole(n.r) : n.arg ? whole(n.arg) : true;
    }

    // reads an expression in the usual notation, as text or as its tokens;
    // null if it is not one. It may stop early ("2 +", "2 × (3"), as a copied line can
    function parse(s) {
        var toks = typeof s === 'string' ? tokens(s) : s, i = 0, tree;

        function end() {
            return i >= toks.length;
        }

        function is(v, at) {
            var t = toks[at === undefined ? i : at];
            return !!t && t.t === 'op' && t.v === v;
        }

        function need(n) {
            if (!whole(n)) throw BAD;
            return n;
        }

        // the bracket of function f the text leaves open, "sin(30": closed as '=' would close
        // it, and f marked, so typing it again tan-first leaves it open
        function shut(n, f) {
            var m = n;
            while (m.t === 'bin' && m.op === '×' && m.r) m = m.r; // of what a function takes in a graph, its last: sin 2(x
            if (m.t === 'group' && m.open && whole(m.arg)) {
                m.open = false;
                f.open = true;
            }
            return n;
        }

        function signed(v) {
            return v.charAt(0) === '-' ? { t: 'neg', arg: { t: 'num', v: v.slice(1) } } : { t: 'num', v: v };
        }

        // the power of a function written after its name, sin²x or sin^2 x as (sin x)², as a whole number; else none
        function raised() {
            var t = toks[i];
            if (t && t.t === 'sup' && /^\d+$/.test(t.v)) {
                i++;
                return t.v;
            }
            if (is('^') && toks[i + 1] && toks[i + 1].t === 'num' && /^\d+$/.test(toks[i + 1].v)) {
                i += 2;
                return toks[i - 1].v;
            }
            return null;
        }

        // arcsec, arccsc and arccot of f's number, as arccos(1/x), arcsin(1/x) and arccos(x/√(1 + x²))
        function arcOf(f) {
            var g = { t: 'group', arg: f.arg }, one = { t: 'num', v: '1' };
            if (f.key === 'asec') return { t: 'fn', key: 'cos-1', arg: { t: 'bin', op: '÷', l: one, r: g } };
            if (f.key === 'acsc') return { t: 'fn', key: 'sin-1', arg: { t: 'bin', op: '÷', l: one, r: g } };
            return { t: 'fn', key: 'cos-1', arg: { t: 'bin', op: '÷', l: g, r: { t: 'fn', key: '√', arg: { t: 'bin', op: '+', l: one, r: { t: 'post', key: 'x2', arg: g } } } } };
        }

        // sech, csch, coth, cbrt and gamma of f's number, of the functions there are
        function madeOf(f) {
            if (f.key === 'cbrt') return { t: 'fn', key: '∛', arg: f.arg };
            if (f.key === 'gamma') return { t: 'post', key: 'x!', arg: { t: 'bin', op: '–', l: { t: 'group', arg: f.arg }, r: { t: 'num', v: '1' } } };
            return { t: 'fn', key: '1/x', arg: { t: 'fn', key: { sech: 'cosh', csch: 'sinh', coth: 'tanh' }[f.key], arg: f.arg } };
        }

        // a function of numbers between ; in brackets, by its name and them, of the functions there are
        function ofArgs(name, a) {
            var x = { t: 'const', v: 'x' }, z, s;
            function num(n) { return { t: 'num', v: String(n) }; }
            function bin(op, l, r) { return { t: 'bin', op: op, l: l, r: r }; }
            function fn(key, arg) { return { t: 'fn', key: key, arg: arg }; }
            function fixed(n) { return n.t === 'num' || (n.t === 'group' || n.t === 'neg') && fixed(n.arg) || n.t === 'bin' && fixed(n.l) && fixed(n.r); }
            if (name === 'nthroot') return bin('x√y', a[0], a[1] || num(2));
            if (name === 'hypot') return fn('√', bin('+', { t: 'post', key: 'x2', arg: a[0] }, { t: 'post', key: 'x2', arg: a[1] }));
            if (name === 'length') return num(a.length);
            if (name === 'logbase') return bin('logy', a[0], a[1]);
            if (/^(tdist|mean|median|stdevp?|total)$/.test(name)) { // of as many numbers as there are, each of them l or r of a ;
                if (name === 'tdist') a = [x].concat(a);
                s = { t: 'many', key: name, arg: a.reduce(function (l, r) { return bin(';', l, r); }) };
                return a.every(fixed) ? num(valueAt(s, 0, 0)) : s; // of numbers alone, worked out once
            }
            if (name === 'normaldist') a = [x].concat(a);
            s = a[2] || num(1);
            z = bin('–', a[0], a[1] || num(0));
            s = { t: 'post', key: 'x2', arg: fn('√', s) }; // the deviation, of no value below 0
            z = bin('÷', z, s);
            if (name === 'normalcdf') return bin('÷', bin('+', num(1), fn('erf', bin('÷', z, num(Math.SQRT2)))), num(2));
            return bin('÷', fn('ex', { t: 'neg', arg: bin('÷', { t: 'post', key: 'x2', arg: z }, num(2)) }), bin('×', s, num(Math.sqrt(2 * PI))));
        }

        function inverse() { // sin⁻¹, sin^-1, sin^(-1)
            var open;
            if (!end() && toks[i].t === 'sup' && toks[i].v === '-1') {
                i++;
                return true;
            }
            open = is('(', i + 1) ? 1 : 0;
            if (is('^') && is('-', i + 1 + open) && toks[i + 2 + open] && toks[i + 2 + open].v === '1' &&
                (!open || is(')', i + 4))) {
                i += 3 + 2 * open;
                return true;
            }
            return false;
        }

        function primary() {
            var t = toks[i++], n, f, p;
            if (!t) throw BAD;
            if (t.t === 'num' || t.t === 'const') return t;
            if (t.t === 'op' && t.v === '(') {
                if (end()) return { t: 'group', arg: null, open: true };
                n = sum();
                if (is(')')) {
                    i++;
                    return { t: 'group', arg: n };
                }
                if (!end()) throw BAD;
                return { t: 'group', arg: n, open: true };
            }
            if (t.t === 'fn' && t.v === 'call') { // f(2x): what f of another box is there
                f = { t: 'call', c: t.of };
                f.arg = need(shut(primary(), f));
                return f;
            }
            if (t.t === 'fn' && (t.v === 'min' || t.v === 'max')) { // max(x, 2, -x): the largest of them, two at a time
                if (!is('(')) throw BAD;
                i++;
                n = need(sum());
                while (is(';')) {
                    i++;
                    n = { t: 'bin', op: t.v, l: n, r: need(sum()) };
                }
                if (is(')')) {
                    i++;
                    return { t: 'group', arg: n };
                }
                if (!end()) throw BAD;
                return { t: 'group', arg: n, open: true };
            }
            if (t.t === 'fn' && /^(sum|prod|int)$/.test(t.v)) { // sum(k^2, k, 1, 10): what is summed, its letter, from and to
                if (!is('(')) throw BAD;
                i++;
                n = { t: t.v, arg: need(sum()) };
                f = is(';') && toks[i + 1];
                if (!f || f.t !== 'const' || !(f.p || f.v === 'x') || !is(';', i + 2)) throw BAD;
                n.v = f.v;
                i += 3;
                n.l = need(sum());
                if (!is(';')) throw BAD;
                i++;
                n.r = need(sum());
                if (is(')')) i++;
                else if (!end()) throw BAD;
                return n;
            }
            if (t.t === 'fn' && t.v === 'pair') { // mod(x, 3), gcd(x, 12), nCr(5, 2) in a graph: as x mod 3
                if (!is('(')) throw BAD;
                i++;
                n = need(sum());
                if (!is(';')) throw BAD;
                i++;
                n = { t: 'bin', op: t.op, l: n, r: need(sum()) };
                if (is(')')) {
                    i++;
                    return { t: 'group', arg: n };
                }
                if (!end()) throw BAD;
                return { t: 'group', arg: n, open: true };
            }
            if (t.t === 'fn' && (t.v === 'args' || (t.v === 'round' && t.run && is('(')))) { // hypot(x, 3); round(x, 2), to 2 decimals
                if (!is('(')) throw BAD;
                i++;
                n = [];
                if (!is(')')) {
                    n.push(need(sum()));
                    while (is(';')) {
                        i++;
                        n.push(need(sum()));
                    }
                }
                if (t.v === 'round') {
                    if (n.length > 2) throw BAD;
                    if (n.length === 2) {
                        f = { t: 'fn', key: '10x', arg: n[1] };
                        n = { t: 'bin', op: '÷', l: { t: 'fn', key: 'round', arg: { t: 'bin', op: '×', l: n[0], r: f } }, r: f };
                    } else {
                        n = { t: 'fn', key: 'round', arg: { t: 'group', arg: need(n[0]) } }; // round(x), as any function
                    }
                } else {
                    if (n.length < GRAPH_ARGS[t.name][0] || n.length > GRAPH_ARGS[t.name][1]) throw BAD;
                    n = ofArgs(t.name, n);
                }
                if (is(')')) i++;
                else if (!end()) throw BAD;
                return { t: 'group', arg: n };
            }
            if (t.t === 'fn' && t.v === 'logy') { // log₂(8): the number, then its base
                n = is('(') ? primary() : t.run ? run() : postfix();
                if (n.t === 'group') n = n.arg;
                return { t: 'bin', op: 'logy', l: need(n), r: t.b === null ? null : { t: 'num', v: t.b } };
            }
            if (t.t === 'fn') {
                f = { t: 'fn', key: /^(sin|cos|tan)h?$/.test(t.v) && inverse() ? t.v + '-1' : t.v };
                p = t.run && raised(); // sin²x, sin^2 x in a graph: (sin x)²
                f.arg = need(shut(is('(') ? primary() : t.run ? run() : postfix(), f));
                if (/^(sin|cos|tan)$/.test(f.key) && angled(f.arg)) f.deg = 1; // sin(30°) is 0.5 in Rad as well
                if (/^(asec|acsc|acot)$/.test(f.key)) f = arcOf(f);
                if (/^(sech|csch|coth|cbrt|gamma)$/.test(f.key)) f = madeOf(f);
                return !p ? f : p === '2' || p === '3' ? { t: 'post', key: 'x' + p, arg: f } : { t: 'bin', op: 'yx', l: f, r: { t: 'num', v: p } };
            }
            if (t.t === 'op' && t.v === '√') {
                f = { t: 'fn', key: '√' };
                f.arg = need(shut(postfix(), f));
                return f;
            }
            if (t.t === 'sup' && is('√')) { // ³√8
                i++;
                n = need(postfix());
                return { t: 'bin', op: 'x√y', l: n, r: t.v === 'x' ? null : signed(t.v) };
            }
            throw BAD;
        }

        function postfix() {
            var n = primary(), t;
            for (; !end(); i++) {
                t = toks[i];
                if (t.t === 'op' && (t.v === '!' || t.v === '%')) {
                    n = { t: 'post', key: t.v === '!' ? 'x!' : '%', arg: need(n) };
                } else if (t.t === 'sup' && t.v !== 'x' && !is('√', i + 1)) {
                    n = t.v === '2' || t.v === '3' ? { t: 'post', key: 'x' + t.v, arg: need(n) } :
                        { t: 'bin', op: 'yx', l: need(n), r: signed(t.v) };
                } else {
                    break;
                }
            }
            return n;
        }

        // What a function with no brackets takes in a graph: a value, its sign and power with it, and each
        // multiplied after it with no sign between: sin 2x, sin 2πx, sin 2(x + 1), sin x^2 as sin(x²), sin -x.
        // Not past ×, ÷, +, – or another function: sin x cos x is sin(x) × cos(x), sin 2x + 1 is sin(2x) + 1
        function run() {
            var n = unary();
            while (!end() && (is('(') || is('√') || /^(const|sup)$/.test(toks[i].t) || numberAfter())) {
                n = { t: 'bin', op: '×', l: need(n), r: power() };
            }
            return n;
        }

        // In a graph, a power of a number, e or π whose power starts with a number takes all multiplied after
        // that, as Desmos: e^2x is e^(2x), 10^-3x is 10^(-3x). Not of a letter, x^2y being x² × y, a's of a^2x a
        // slider's; nor a power of a letter, e^x y being e^x × y
        function lifted(caret, n) {
            var t = toks[i], u = toks[i + 1];
            return !!caret.run && (n.t === 'num' || (n.t === 'const' && !n.p && /^[eπτ]$/.test(n.v))) && !!t &&
                (t.t === 'num' || (t.t === 'const' && /^[πτ]$/.test(t.v)) || (t.v === '-' && !!u && (u.t === 'num' || (u.t === 'const' && /^[πτ]$/.test(u.v)))));
        }

        function power() {
            var n = postfix(), op, r, f, caret, lift;
            if (is('logy')) { // 8 logᵧ 2, as the key is pressed
                i++;
                return { t: 'bin', op: 'logy', l: need(n), r: end() ? null : unary() };
            }
            if (!is('^') && !is('EE')) return n;
            caret = toks[i];
            op = toks[i++].v === '^' ? 'yx' : 'EE';
            lift = op === 'yx' && lifted(caret, n);
            if (op === 'yx' && n.t === 'const' && n.v === 'e') {
                f = { t: 'fn', key: 'ex' };
                f.arg = need(shut(lift ? run() : unary(), f));
                return f;
            }
            r = end() ? null : lift ? run() : unary();
            if (op === 'yx' && r && r.t === 'group' && r.arg && r.arg.t === 'bin' && r.arg.op === '÷' && r.arg.r &&
                r.arg.l.t === 'num' && +r.arg.l.v === 1) { // 8^(1/3) is the root, so ³√-8 stays -2
                return { t: 'bin', op: 'x√y', l: need(n), r: r.arg.r };
            }
            return { t: 'bin', op: op, l: need(n), r: r };
        }

        function unary() {
            if (is('-')) {
                i++;
                return { t: 'neg', arg: need(unary()) };
            }
            if (is('+')) i++;
            return power();
        }

        // nCr, nPr, gcd and lcm hold tighter than × and ÷, looser than powers
        function combo() {
            var n = unary(), op;
            while (is('nCr') || is('nPr') || is('gcd') || is('lcm')) {
                op = toks[i++].v;
                n = { t: 'bin', op: op, l: need(n), r: end() ? null : unary() };
            }
            return n;
        }

        function product() {
            var n = combo(), op;
            for (;;) {
                if (is('×') || is('÷') || is('mod')) op = toks[i++].v;
                else if (!end() && (is('(') || is('√') || /^(fn|const|sup)$/.test(toks[i].t) || numberAfter())) op = '×'; // 2π, 2(3 + 4), π2, (3)4
                else return n;
                n = { t: 'bin', op: op, l: need(n), r: end() ? null : combo() };
            }
        }

        // a number straight after π, e, a letter, a ), a ! or % or a raised number, as π2, A2, (3)4, 5!6 or 4²3,
        // is times it; not after a number, 12 50, nor after x, as x2 may mean x²
        function numberAfter() {
            var p = toks[i - 1];
            return toks[i].t === 'num' && (p.t === 'const' && /^(π|τ|e|[A-J])$/.test(p.v) || p.t === 'sup' ||
                (p.t === 'op' && /^[)!%]$/.test(p.v)));
        }

        function sum() {
            var n = product(), op;
            while (is('+') || is('-')) {
                op = toks[i++].v === '+' ? '+' : '–';
                n = { t: 'bin', op: op, l: need(n), r: end() ? null : product() };
            }
            return n;
        }

        if (!toks || !toks.length) return null;
        try {
            tree = sum();
        } catch (err) {
            if (err !== BAD) throw err;
            return null;
        }
        return end() ? tree : null;
    }

    // ---------- graphs ---------- //

    // false if anything of the expression is missing: "x +", "2 × ()"
    function complete(n) {
        if (!n) return false;
        if (n.t === 'bin' || gathers(n)) return complete(n.l) && complete(n.r) && (!gathers(n) || complete(n.arg));
        return n.t === 'group' || n.arg !== undefined ? complete(n.arg) : true;
    }

    // true if the expression has a function of an angle, whose graph depends on Deg or Rad
    function angular(n) {
        return !!n && ((n.t === 'fn' && ANGLE.test(n.key)) || (n.t === 'call' && !!n.c.angles) || angular(n.arg) || angular(n.l) || angular(n.r));
    }

    // true if the expression has a slope found by steps, whose values are only so near: d/dx, f′(x)
    function rough(n) {
        return !!n && ((n.t === 'call' && !!n.c.rough) || rough(n.arg) || rough(n.l) || rough(n.r));
    }

    // The value of an expression read by parse, at x, angles in unit deg, its letters of
    // their own in vars, 1 for one not set. A graph needs hundreds of them at a time, so
    // + – × ÷ are the machine's own, unless exact: worked out as the display does, for the
    // value a point of the graph shows
    function valueAt(n, x, deg, exact, vars, y) {
        var a, b;
        switch (n.t) {
            case 'num': return +n.v;
            case 'const':
                if (n.p) return vars && typeof vars[n.v] === 'number' ? vars[n.v] : 1;
                if (VAR.test(n.v)) return stored[n.v];
                if (n.v === 'ρ') return Math.hypot(x, y); // r and θ of a polar equation, of the place x, y
                if (n.v === 'θ') return (Math.atan2(y, x) + (y < 0 ? 2 * PI : 0)) * (deg === 2 ? 200 : deg ? 180 : PI) / PI;
                return n.v === 'x' ? x : n.v === 'y' ? y : n.v === 'π' ? PI : n.v === 'τ' ? 2 * PI : Math.E;
            case 'group': return valueAt(n.arg, x, deg, exact, vars, y);
            case 'call':
                a = valueAt(n.arg, x, deg, exact, vars, y);
                return isFinite(a) ? n.c.at(a, deg, exact) : NaN;
            case 'neg': return -valueAt(n.arg, x, deg, exact, vars, y);
            case 'sum':
            case 'prod':
            case 'int': return gathered(n, x, deg, exact, vars, y);
            case 'many': return valueOfMany(n.key, numbersOf(n).map(function (m) { return valueAt(m, x, deg, exact, vars, y); }));
            case 'fn':
            case 'post':
                a = valueAt(n.arg, x, deg, exact, vars, y);
                if (!isFinite(a)) return NaN;
                if (n.key === '%') return a / 100;
                if (!exact && n.key === 'x2') return a * a;
                if (!exact && n.key === 'x3') return a * a * a;
                return UNARY[n.key].f(a, n.deg === undefined ? deg : n.deg);
            default:
                a = valueAt(n.l, x, deg, exact, vars, y);
                b = valueAt(n.r, x, deg, exact, vars, y);
                if (!isFinite(a) || !isFinite(b)) return NaN;
                if (exact) return binary(n.op, a, b);
                switch (n.op) {
                    case '+': return a + b;
                    case '–': return a - b;
                    case '×': return a * b;
                    case '÷': return a / b;
                    case 'yx': return Math.pow(a, b);
                }
                return binary(n.op, a, b);
        }
    }

    // the numbers of a function of many, as parse has them: l and r of a ; and of the one in its l
    function numbersOf(n) {
        var out = [];
        for (n = n.arg; n.t === 'bin' && n.op === ';'; n = n.l) out.unshift(n.r);
        return [n].concat(out);
    }

    // The value of a function of many numbers, by its name: mean, median, total, and the standard deviation of a sample,
    // stdev, or of all there are, stdevp; or the density of Student's t at the first, of as many degrees as the second
    function valueOfMany(key, a) {
        var n = a.length, sum = 0, v, mean;
        if (!a.every(isFinite)) return NaN;
        if (key === 'tdist') {
            v = a[1];
            if (!(v > 0)) return NaN;
            sum = v > 300 ? Math.sqrt(v / 2) * (1 - 0.25 / v + 1 / (32 * v * v)) : factorial((v - 1) / 2) / factorial(v / 2 - 1); // Γ((v + 1)/2) ÷ Γ(v/2)
            return sum / Math.sqrt(v * PI) * Math.exp(-(v + 1) / 2 * Math.log1p(a[0] * a[0] / v));
        }
        if (key === 'median') {
            a = a.slice().sort(function (p, q) { return p - q; });
            return tidy((a[(n - 1) >> 1] + a[n >> 1]) / 2);
        }
        a.forEach(function (x) { sum = arith('+', sum, x); });
        if (key === 'total') return sum;
        mean = sum / n;
        if (key === 'mean') return tidy(mean);
        if (key === 'stdev' && n < 2) return NaN;
        return Math.sqrt(a.reduce(function (t, x) { return t + (x - mean) * (x - mean); }, 0) / (key === 'stdev' ? n - 1 : n));
    }

    // true for a sum, a product or an integral, as parse reads sum(k^2, k, 1, 10): arg is what is
    // summed, v its letter, l and r its ends
    function gathers(n) {
        return n.t === 'sum' || n.t === 'prod' || n.t === 'int';
    }

    // What a sum or product n sums at its letter k, with all of it that stays the same at every x worked out once and kept: of
    // cos(x ln(k))/sqrt(k) at 7, ln(7) and sqrt(7) are numbers. What a function of an angle gives is not, as it goes with the
    // unit, nor is a letter of a slider or a stored one, nor a sum within it, which finds k as before. Of 1000 terms at most
    function termOf(n, k) {
        if (n.v === 'x' || Math.abs(k) > 500) return n.arg;
        n.settled = n.settled || {};
        return n.settled[k] || (n.settled[k] = settle(n.arg, function (v) { return v === n.v ? k : undefined; }));
    }

    // n with what stays the same worked out: of gives the value of a letter, undefined for one that may change; with deg,
    // the unit of angles, a function of an angle that stays too, as cos(62a) of a curve of t while a stays
    function settle(n, of, deg) {
        var out, v;
        if (n.t === 'group') return settle(n.arg, of, deg);
        if (n.t === 'const') {
            if (n.p) return isFinite(v = of(n.v)) ? { t: 'num', v: v } : n;
            return /^[πτe]$/.test(n.v) ? { t: 'num', v: valueAt(n, 0, 0) } : n;
        }
        if (!/^(neg|fn|post|bin)$/.test(n.t)) return n;
        out = Object.assign({}, n);
        if (n.t === 'bin') {
            out.l = settle(n.l, of, deg);
            out.r = settle(n.r, of, deg);
            if (out.l.t !== 'num' || out.r.t !== 'num') return out;
        } else {
            out.arg = settle(n.arg, of, deg);
            if (out.arg.t !== 'num' || n.t !== 'neg' && deg === undefined && ANGLE.test(n.key)) return out;
        }
        v = valueAt(out, 0, deg || 0);
        return isFinite(v) ? { t: 'num', v: v } : out;
    }

    // The value of a sum, product or integral at x: of what it sums as its letter goes from the
    // one end to the other; of the whole numbers between them, MAX_TERMS at most, else none;
    // an integral as area finds it, less where its ends are the other way
    function gathered(n, x, deg, exact, vars, y) {
        var a = valueAt(n.l, x, deg, exact, vars, y), b = valueAt(n.r, x, deg, exact, vars, y), at = Object.create(vars || null), k, r;
        function of(u) {
            if (n.v === 'x') return valueAt(n.arg, u, deg, exact, vars, y);
            at[n.v] = u;
            return valueAt(n.t === 'int' || exact ? n.arg : termOf(n, u), x, deg, exact, at, y);
        }
        if (!isFinite(a) || !isFinite(b)) return NaN;
        if (n.t === 'int') {
            exact = false;
            return a <= b ? area({ at: of }, a, b, deg) : -area({ at: of }, b, a, deg);
        }
        a = Math.ceil(a - 1e-9);
        b = Math.floor(b + 1e-9);
        if (b - a >= MAX_TERMS) return NaN;
        r = n.t === 'sum' ? 0 : 1;
        for (k = a; k <= b && isFinite(r); k++) r = n.t === 'prod' ? r * of(k) : exact ? binary('+', r, of(k)) : r + of(k);
        return r;
    }

    // What a sum or product reaches as x goes from x0 to x1, of what of(k, at) finds each of its
    // terms reaches, at holding k as its letter's value. A term that comes or goes on the way, as
    // of sum(k, k, 1, x) at a whole x, is anywhere from none (0, or 1 of a product) to what it
    // reaches, and the sum not whole: a step, as floor x has. None past MAX_TERMS; null where it cannot tell
    function terms(n, x0, x1, deg, vars, y0, y1, of) {
        var a = reachOf(n.l, x0, x1, deg, vars, y0, y1), b = reachOf(n.r, x0, x1, deg, vars, y0, y1), at = Object.create(vars || null),
            none = n.t === 'sum' ? 0 : 1, r = [none, none, true], from, first, to, last, k, t;
        if (!a || !b) return null;
        if (isNaN(a[0]) || isNaN(b[0])) return [NaN, NaN, false];
        from = Math.ceil(a[0] - 1e-9); // from the first that may be in to the last that may be
        first = Math.ceil(a[1] - 1e-9); // from the first that is always in to the last that is
        to = Math.floor(b[1] + 1e-9);
        last = Math.floor(b[0] + 1e-9);
        if (!(last - first < MAX_TERMS)) return [NaN, NaN, false];
        if (!(to - from < MAX_TERMS)) return [-Infinity, Infinity, false];
        if (from !== first || to !== last) r[2] = false;
        for (k = from; k <= to; k++) {
            at[n.v] = k;
            t = of(k, at);
            if (!t) return null;
            if (k < first || k > last) {
                if (isNaN(t[0])) continue; // where it is in it has no value; elsewhere it is not there
                t = [Math.min(t[0], none), Math.max(t[1], none), false];
            } else if (isNaN(t[0])) {
                return [NaN, NaN, false];
            }
            r = none ? reachOf({ t: 'bin', op: '×', l: { t: 'r', r: r }, r: { t: 'r', r: t } }) : [r[0] + t[0], r[1] + t[1], r[2] && t[2]];
        }
        return isNaN(r[0]) || isNaN(r[1]) ? [-Infinity, Infinity, false] : r;
    }

    // The values an expression read by parse takes as x goes from x0 to x1, as valueAt finds
    // them: [lowest, highest, whole], whole true where it has a value all the way and no jump.
    // Never narrower than they are, maybe wider, as of x – x; ±Infinity where they may have no
    // end, as tan x has at 90°. [NaN, NaN, false] where it has no value at all; null where it
    // cannot tell, as of a function it does not know. The graph halves where they are wide
    function reachOf(n, x0, x1, deg, vars, y0, y1) {
        var a, b, v, d;
        switch (n.t) {
            case 'r': return n.r && (isNaN(n.r[0]) ? none() : n.r); // a reach found already, as slopeReachOf gives it
            case 'sum':
            case 'prod':
                return terms(n, x0, x1, deg, vars, y0, y1, function (k, at) {
                    return n.v === 'x' ? reachOf(n.arg, k, k, deg, vars, y0, y1) : reachOf(termOf(n, k), x0, x1, deg, at, y0, y1);
                });
            case 'int': return null;
            case 'many': // the mean, median and total go up as each of their numbers does; the rest only where none of them moves
                a = numbersOf(n).map(function (m) { return reachOf(m, x0, x1, deg, vars, y0, y1); });
                if (!a.every(Boolean)) return null;
                if (a.some(function (r) { return isNaN(r[0]); })) return none();
                if (!/^(mean|median|total)$/.test(n.key) && a.some(function (r) { return r[0] !== r[1]; })) return null;
                return checked([0, 1].map(function (k) { return valueOfMany(n.key, a.map(function (r) { return r[k]; })); }).concat(a.every(function (r) { return r[2]; })));
            case 'num': return point(+n.v);
            case 'const':
                if (n.p) return point(vars && typeof vars[n.v] === 'number' ? vars[n.v] : 1);
                if (VAR.test(n.v)) return point(stored[n.v]);
                if (n.v === 'ρ' || n.v === 'θ') return y0 === undefined ? null : polarReach(n.v === 'θ');
                return n.v === 'x' ? [x0, x1, true] : n.v === 'y' ? (y0 === undefined ? null : [y0, y1, true]) : point(n.v === 'π' ? PI : n.v === 'τ' ? 2 * PI : Math.E);
            case 'group': return reachOf(n.arg, x0, x1, deg, vars, y0, y1);
            case 'call':
                a = reachOf(n.arg, x0, x1, deg, vars, y0, y1);
                if (!a || isNaN(a[0])) return a;
                if (!n.c.reach) return null;
                if (!isFinite(a[0]) || !isFinite(a[1])) return [-Infinity, Infinity, false];
                b = n.c.reach(a[0], a[1], deg);
                return b && checked([b[0], b[1], a[2] && b[2]]);
            case 'neg':
                a = reachOf(n.arg, x0, x1, deg, vars, y0, y1);
                if (!a) return a;
                b = [-a[1], -a[0], a[2]];
                if (a.hole) b.hole = [-a.hole[1], -a.hole[0]];
                return b;
            case 'fn':
            case 'post':
                a = reachOf(n.arg, x0, x1, deg, vars, y0, y1);
                if (!a || isNaN(a[0])) return a;
                d = n.deg === undefined ? deg : n.deg;
                v = UNARY[n.key] && UNARY[n.key].f;
                switch (n.key) {
                    case '%': return [a[0] / 100, a[1] / 100, a[2]];
                    case '1/x': return over(a);
                    case 'x2': return power(a, 2);
                    case 'x3':
                    case '∛':
                    case 'ex':
                    case '2x':
                    case '10x':
                    case 'tan-1':
                    case 'sinh':
                    case 'tanh':
                    case 'erf':
                    case 'sinh-1': return rising(v, a, d);
                    case '√':
                    case 'log':
                    case 'ln':
                    case 'log2':
                        if (a[1] < 0 || (a[1] === 0 && n.key !== '√')) return none();
                        if (n.key === '√' || a[0] > 0) return rising(v, [Math.max(0, a[0]), a[1], a[2] && a[0] >= 0], d);
                        return checked([-Infinity, v(a[1]), false]);
                    case 'sin-1':
                    case 'cos-1':
                    case 'cosh-1':
                    case 'tanh-1':
                        b = n.key === 'cosh-1' ? [1, Infinity] : [-1, 1];
                        if (a[1] < b[0] || a[0] > b[1]) return none();
                        a = [Math.max(b[0], a[0]), Math.min(b[1], a[1]), a[2] && a[0] >= b[0] && a[1] <= b[1]];
                        return n.key === 'cos-1' ? checked([v(a[1], d), v(a[0], d), a[2]]) : rising(v, a, d);
                    case 'cosh': return a[0] >= 0 ? rising(v, a) : a[1] <= 0 ? rising(v, [-a[1], -a[0], a[2]]) : checked([1, v(Math.max(-a[0], a[1])), a[2]]);
                    case 'abs': return a[0] >= 0 ? a : a[1] <= 0 ? [-a[1], -a[0], a[2]] : [0, Math.max(-a[0], a[1]), a[2]];
                    case 'round':
                    case 'floor':
                    case 'ceil':
                    case 'trunc':
                    case 'sign':
                        b = rising(v, a);
                        return [b[0], b[1], b[2] && b[0] === b[1]];
                    case 'sin': return wave(v, a, d, PI / 2);
                    case 'cos': return wave(v, a, d, 0);
                    case 'sec': return over(wave(UNARY.cos.f, a, d, 0));
                    case 'csc': return over(wave(UNARY.sin.f, a, d, PI / 2));
                    case 'cot': return times(wave(UNARY.cos.f, a, d, 0), over(wave(UNARY.sin.f, a, d, PI / 2)));
                    case 'tan': // across one 90°, all but what is between tan at the end and at the start; from one that
                        // ends at a 90°, where it has no value, as in Deg, on to no end that way
                        b = turn(a, d);
                        if (!(b[1] - b[0] < PI)) return [-Infinity, Infinity, false];
                        v = [v(a[0], d), v(a[1], d)];
                        if (Math.floor((b[0] - PI / 2) / PI) !== Math.floor((b[1] - PI / 2) / PI)) {
                            return isNaN(v[1]) ? (isNaN(v[0]) ? [-Infinity, Infinity, false] : [v[0], Infinity, false]) : apart(v[1], v[0]);
                        }
                        if (isNaN(v[0])) return isNaN(v[1]) ? [-Infinity, Infinity, false] : [-Infinity, v[1], false];
                        return v[0] <= v[1] ? [v[0], v[1], a[2]] : apart(v[1], v[0]); // a 90° the turn did not show
                }
                return null;
            default:
                a = reachOf(n.l, x0, x1, deg, vars, y0, y1);
                b = n.r && reachOf(n.r, x0, x1, deg, vars, y0, y1);
                if (!a || !b) return null;
                if (isNaN(a[0]) || isNaN(b[0])) return none();
                switch (n.op) {
                    case '+': return checked([a[0] + b[0], a[1] + b[1], a[2] && b[2]]);
                    case '–': return checked([a[0] - b[1], a[1] - b[0], a[2] && b[2]]);
                    case '×': return times(a, b);
                    case '÷': return times(a, over(b));
                    case 'yx':
                        if (b[0] === b[1]) return power(a, b[0]);
                        if (a[0] > 0) { // e^(y ln x)
                            v = times(b, [Math.log(a[0]), Math.log(a[1]), a[2]]);
                            return checked([Math.exp(v[0]), Math.exp(v[1]), v[2] && b[2]]);
                        }
                        return null;
                    case 'logy': // of a base that stays, ln over ln of the base
                        if (b[0] !== b[1] || !(b[0] > 0) || b[0] === 1) return null;
                        v = reachOf({ t: 'fn', key: 'ln', arg: n.l }, x0, x1, deg, vars, y0, y1);
                        return v && (isNaN(v[0]) ? v : times(v, point(1 / Math.log(b[0]))));
                    case 'min': return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), a[2] && b[2]];
                    case 'max': return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), a[2] && b[2]];
                    case 'mod': return modReach(a, b);
                }
                return null;
        }

        function point(k) {
            return isFinite(k) ? [k, k, true] : none();
        }
        // how far from 0, or at what angle, the places of x0 to x1 and y0 to y1 are: the angle of its corners,
        // all of a turn if 0 is in it or it is across the x axis on the right, where a turn starts again
        function polarReach(angle) {
            var all, k = (deg === 2 ? 200 : deg ? 180 : PI) / PI;
            if (!angle) {
                return [Math.hypot(Math.max(x0, -x1, 0), Math.max(y0, -y1, 0)), Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1)), true];
            }
            if (y0 < 0 && y1 >= 0 && x1 >= 0 || x0 <= 0 && x1 >= 0 && y0 <= 0 && y1 >= 0) return [0, 2 * PI * k, false];
            all = [[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map(function (q) { return (Math.atan2(q[1], q[0]) + (q[1] < 0 ? 2 * PI : 0)) * k; });
            return [Math.min.apply(null, all), Math.max.apply(null, all), true];
        }
        // a mod b, b staying, as mod has it: a less the whole number of b at or below it, from 0 toward b. Of a within
        // one such step, a less it; else all of 0 to b, with a jump, x mod 3 at 3. Not of a b that moves
        function modReach(a, b) {
            var k = b[0], u0 = Math.min(a[0] / k, a[1] / k), u1 = Math.max(a[0] / k, a[1] / k), n = Math.floor(u0), r0, r1;
            if (b[0] !== b[1] || !k || !isFinite(u0) || !isFinite(u1)) return null;
            if (Math.floor(u1) === n && u0 - n > 1e-12 && n + 1 - u1 > 1e-12) { // not by a step, as near as numbers tell
                r0 = a[0] - n * k;
                r1 = a[1] - n * k;
                return [Math.min(r0, r1), Math.max(r0, r1), a[2]];
            }
            return [Math.min(0, k), Math.max(0, k), false];
        }
        function none() {
            return [NaN, NaN, false];
        }
        // with no end to it, it is not whole: its end may be one too large for the machine, as e^1000 is
        function checked(r) {
            if (isNaN(r[0]) || isNaN(r[1])) return [-Infinity, Infinity, false];
            return isFinite(r[0]) && isFinite(r[1]) ? r : [r[0], r[1], false];
        }
        // of a function that only goes up
        function rising(f, s, d) {
            return checked([f(s[0], d), f(s[1], d), s[2]]);
        }
        function times(s, t) {
            var all = [s[0] * t[0], s[0] * t[1], s[1] * t[0], s[1] * t[1]];
            if (all.some(isNaN)) return [-Infinity, Infinity, false]; // 0 times no end
            return checked([Math.min.apply(null, all), Math.max.apply(null, all), s[2] && t[2]]);
        }
        // with no end either way, as tan x across 90°, but never between h0 and h1, its hole: from
        // tan x at the end of the stretch to tan x at its start, 1 over which over has no end
        function apart(h0, h1) {
            var r = [-Infinity, Infinity, false];
            if (h0 < h1) r.hole = [h0, h1];
            return r;
        }
        // 1 over it: no end and no value at 0. Of one with a hole round 0, as 1 over tan x has at
        // 90°, 0 there; of one across 0, with a hole round 0, as 1/(1/x) is x
        function over(s) {
            if (s.hole && s.hole[0] < 0 && s.hole[1] > 0) return [1 / s.hole[0], 1 / s.hole[1], false];
            if (s[0] > 0 || s[1] < 0) return checked([1 / s[1], 1 / s[0], s[2]]);
            if (s[0] === 0 && s[1] === 0) return none();
            if (s[0] < 0 && s[1] > 0) return apart(1 / s[0], 1 / s[1]);
            return [s[0] === 0 ? 1 / s[1] : -Infinity, s[1] === 0 ? 1 / s[0] : Infinity, false];
        }
        // s to the power p, as Math.pow takes it: of a negative number only to a whole power
        function power(s, p) {
            var big;
            if (p === 0) return [1, 1, s[2]];
            if (p < 0) return over(power(s, -p));
            if (Number.isInteger(p)) {
                if (p % 2 || s[0] >= 0) return checked([Math.pow(s[0], p), Math.pow(s[1], p), s[2]]);
                if (s[1] <= 0) return checked([Math.pow(s[1], p), Math.pow(s[0], p), s[2]]);
                big = Math.max(-s[0], s[1]);
                return checked([0, Math.pow(big, p), s[2]]);
            }
            if (s[1] < 0) return none();
            return checked([Math.pow(Math.max(0, s[0]), p), Math.pow(s[1], p), s[2] && s[0] >= 0]);
        }
        // the angles in radians, whatever the unit
        function turn(s, d) {
            var k = d === 2 ? PI / 200 : d ? PI / 180 : 1;
            return [s[0] * k, s[1] * k];
        }
        // sin or cos, at its top where it has one at top + 2πk, its bottom π after
        function wave(f, s, d, top) {
            var t = turn(s, d), ends = [f(s[0], d), f(s[1], d)];
            function has(at) {
                return at + 2 * PI * Math.ceil((t[0] - at) / (2 * PI)) <= t[1];
            }
            if (!(t[1] - t[0] < 2 * PI)) return [-1, 1, s[2]];
            return [has(top + PI) ? -1 : Math.min(ends[0], ends[1]), has(top) ? 1 : Math.max(ends[0], ends[1]), s[2]];
        }
    }

    // What the slope of an expression read by parse, dy/dx, reaches as x goes from x0 to x1, as
    // reachOf has it: from the reach of each part and of its slope, by the rules of slopes, so
    // the slope drawn of a curve, or d/dx typed, is traced as the curve is. Null where it cannot tell
    function slopeReachOf(n, x0, x1, deg, vars) {
        var a, da, b, db, k, d;
        function of(m) {
            return reachOf(m, x0, x1, deg, vars);
        }
        switch (n.t) {
            case 'num': return [0, 0, true];
            case 'const': return n.v === 'y' ? null : [n.v === 'x' ? 1 : 0, n.v === 'x' ? 1 : 0, true];
            case 'group': return slopeReachOf(n.arg, x0, x1, deg, vars);
            case 'sum': // the slopes of its terms summed; of x itself, they stay
                return terms(n, x0, x1, deg, vars, undefined, undefined, function (k, at) {
                    return n.v === 'x' ? [0, 0, true] : slopeReachOf(termOf(n, k), x0, x1, deg, at);
                });
            case 'prod':
            case 'many':
            case 'int': return null;
            case 'neg':
                a = slopeReachOf(n.arg, x0, x1, deg, vars);
                return a && [-a[1], -a[0], a[2]];
            case 'call':
                a = of(n.arg);
                da = slopeReachOf(n.arg, x0, x1, deg, vars);
                if (!a || !da || isNaN(a[0]) || !n.c.slopeReach || !isFinite(a[0]) || !isFinite(a[1])) return a && isNaN(a[0]) ? a : null;
                b = n.c.slopeReach(a[0], a[1], deg);
                return b && times(b, da);
            case 'fn':
            case 'post':
                a = of(n.arg);
                da = slopeReachOf(n.arg, x0, x1, deg, vars);
                if (!a || !da || isNaN(a[0])) return a && isNaN(a[0]) ? a : null;
                d = n.deg === undefined ? deg : n.deg;
                k = d === 2 ? PI / 200 : d ? PI / 180 : 1; // the slope of sin of an angle in degrees has π/180 in it
                b = {
                    '%': function () { return [0.01, 0.01, true]; },
                    '1/x': function () { return minus(div([1, 1, true], sq(a))); },
                    'x2': function () { return times([2, 2, true], a); },
                    'x3': function () { return times([3, 3, true], sq(a)); },
                    'ex': function () { return of(n); },
                    '2x': function () { return times([Math.LN2, Math.LN2, true], of(n)); },
                    '10x': function () { return times([Math.LN10, Math.LN10, true], of(n)); },
                    '√': function () { return div([0.5, 0.5, true], of(n)); },
                    '∛': function () { return div([1, 1, true], times([3, 3, true], sq(of(n)))); },
                    'ln': function () { return div([1, 1, true], a); },
                    'log': function () { return div([1 / Math.LN10, 1 / Math.LN10, true], a); },
                    'log2': function () { return div([1 / Math.LN2, 1 / Math.LN2, true], a); },
                    'sin': function () { return times([k, k, true], reachOf({ t: 'fn', key: 'cos', arg: n.arg, deg: n.deg }, x0, x1, deg, vars)); },
                    'cos': function () { return times([-k, -k, true], reachOf({ t: 'fn', key: 'sin', arg: n.arg, deg: n.deg }, x0, x1, deg, vars)); },
                    'tan': function () { return times([k, k, true], plus([1, 1, true], sq(of(n)))); },
                    'sin-1': function () { return div([1 / k, 1 / k, true], root(plus([1, 1, true], minus(sq(a))))); },
                    'cos-1': function () { return div([-1 / k, -1 / k, true], root(plus([1, 1, true], minus(sq(a))))); },
                    'tan-1': function () { return div([1 / k, 1 / k, true], plus([1, 1, true], sq(a))); },
                    'sinh': function () { return reachOf({ t: 'fn', key: 'cosh', arg: n.arg }, x0, x1, deg, vars); },
                    'cosh': function () { return reachOf({ t: 'fn', key: 'sinh', arg: n.arg }, x0, x1, deg, vars); },
                    'tanh': function () { return plus([1, 1, true], minus(sq(of(n)))); },
                    'sinh-1': function () { return div([1, 1, true], root(plus(sq(a), [1, 1, true]))); },
                    'cosh-1': function () { return div([1, 1, true], root(plus(sq(a), [-1, -1, true]))); },
                    'tanh-1': function () { return div([1, 1, true], plus([1, 1, true], minus(sq(a)))); },
                    'abs': function () { return a[0] > 0 ? [1, 1, true] : a[1] < 0 ? [-1, -1, true] : [-1, 1, false]; },
                    'round': flat,
                    'floor': flat,
                    'ceil': flat,
                    'trunc': flat,
                    'sign': flat,
                    'sec': function () { return times([k, k, true], times(of(n), reachOf({ t: 'fn', key: 'tan', arg: n.arg, deg: n.deg }, x0, x1, deg, vars))); },
                    'csc': function () { return times([-k, -k, true], times(of(n), reachOf({ t: 'fn', key: 'cot', arg: n.arg, deg: n.deg }, x0, x1, deg, vars))); },
                    'cot': function () { return times([-k, -k, true], plus([1, 1, true], sq(of(n)))); }
                }[n.key];
                b = b && b();
                return b && times(b, da);
            default:
                a = of(n.l);
                b = of(n.r);
                da = slopeReachOf(n.l, x0, x1, deg, vars);
                db = slopeReachOf(n.r, x0, x1, deg, vars);
                if (!a || !b || !da || !db) return null;
                if (isNaN(a[0]) || isNaN(b[0])) return [NaN, NaN, false];
                switch (n.op) {
                    case '+': return plus(da, db);
                    case '–': return plus(da, minus(db));
                    case '×': return plus(times(da, b), times(a, db));
                    case '÷': return div(plus(times(da, b), minus(times(a, db))), sq(b));
                    case 'yx':
                        if (b[0] === b[1]) return times(times([b[0], b[0], true], pow(a, b[0] - 1)), da); // x^p
                        if (a[0] > 0) { // x^y as e^(y ln x): times y′ ln x + y x′ / x
                            k = [Math.log(a[0]), Math.log(a[1]), a[2]];
                            return times(of(n), plus(times(db, k), div(times(b, da), a)));
                        }
                        return null;
                    case 'min': // of the one that is the least, either where they may cross
                    case 'max':
                        if (n.op === 'min' ? a[1] < b[0] : a[0] > b[1]) return da;
                        if (n.op === 'min' ? b[1] < a[0] : b[0] > a[1]) return db;
                        return [Math.min(da[0], db[0]), Math.max(da[1], db[1]), false];
                }
                return null;
        }

        // the four rules on reaches, as reachOf works them out
        function plus(s, t) {
            return reachOf({ t: 'bin', op: '+', l: { t: 'r', r: s }, r: { t: 'r', r: t } });
        }
        function times(s, t) {
            return reachOf({ t: 'bin', op: '×', l: { t: 'r', r: s }, r: { t: 'r', r: t } });
        }
        function div(s, t) {
            return reachOf({ t: 'bin', op: '÷', l: { t: 'r', r: s }, r: { t: 'r', r: t } });
        }
        function sq(s) {
            return reachOf({ t: 'post', key: 'x2', arg: { t: 'r', r: s } });
        }
        function pow(s, p) {
            return reachOf({ t: 'bin', op: 'yx', l: { t: 'r', r: s }, r: { t: 'r', r: [p, p, true] } });
        }
        function root(s) {
            return reachOf({ t: 'fn', key: '√', arg: { t: 'r', r: s } });
        }
        function minus(s) {
            return s && [-s[1], -s[0], s[2]];
        }
        // of a whole number of it: 0, but none at a jump
        function flat() {
            var r = of(n);
            return [0, 0, !!r && r[2]];
        }
    }

    // an upright stroke of trace that fills, marked solid (not fill, which every array has), as the graph draws it whatever the curve's style
    function filling(line) {
        line.solid = true;
        return line;
    }

    // The lines as trace draws them, less those hidden under its upright strokes: where a curve goes up
    // and down more than a pixel shows, or is filled between places it has no end, the strokes stand
    // side by side, and a line of it all within them, as high as each and between the first and the
    // last, is not seen. Of tan x and its slope, from where those places are a pixel or so apart, the
    // pieces between them go up the whole plot, thousands of them in all, and stroking them under the
    // strokes is as slow again as the rest. Side by side: no more than 1.5 pixels apart, as the fill
    // has them, the lines being 1.25 pixels wide or more
    function hidden(lines) {
        var ups = lines.filter(function (l) { return l.solid === true; }).map(function (l) {
            return { px: l[0], top: Math.min(l[1], l[3]), bottom: Math.max(l[1], l[3]) };
        }).sort(function (a, b) { return a.px - b.px; });
        if (ups.length < 2) return lines;
        return lines.filter(function (line) {
            var lo = Infinity, hi = -Infinity, top = Infinity, bottom = -Infinity, j, m, n;
            if (line.solid === true) return true;
            for (j = 0; j < line.length; j += 2) {
                lo = Math.min(lo, line[j]);
                hi = Math.max(hi, line[j]);
                top = Math.min(top, line[j + 1]);
                bottom = Math.max(bottom, line[j + 1]);
            }
            for (m = 0, n = ups.length - 1; m < n;) { // the last stroke at lo or before it
                j = (m + n + 1) >> 1;
                if (ups[j].px <= lo + 1e-6) m = j; else n = j - 1;
            }
            if (!(ups[m].px <= lo + 1e-6)) return true;
            for (j = m; j < ups.length; j++) { // each as high as the line, side by side, on to hi or past it
                if (!(ups[j].top <= top + 1e-6 && bottom <= ups[j].bottom + 1e-6) || (j > m && ups[j].px - ups[j - 1].px > 1.5 + 1e-6)) return true;
                if (ups[j].px >= hi - 1e-6) return false;
            }
            return true;
        });
    }

    // The lines that draw a curve of x in a view: x from x0 to x1 across w pixels, y from y0 at
    // the bottom to y1 at the top up h, each as the places [px, py, px, py, …] it goes through,
    // down from the top left. From two values a pixel, and halved between two where the curve
    // may do more than go straight from one to the other, as its reach tells. It breaks at a jump
    // and where it has no value, found to a thousandth of a pixel, and goes on to the edge of the
    // view where it has no end, as tan x has at 90° however far away it is seen; filled between
    // two such less than 3 pixels apart. Where it goes up
    // and down more than a pixel shows, as sin(1000x) or tan x seen from far away do, a stroke
    // up and down the pixel covers all it reaches, as many values are there. view.until: when the
    // time of all that is drawn with it is up, if before its own; the lines then rough, to trace again
    function trace(c, view, deg) {
        var w = view.w, h = view.h, kx = (view.x1 - view.x0) / w, ky = h / (view.y1 - view.y0),
            n = 2 * Math.ceil(w) + 4, more = 40 * n, lines = [], line = null, last = null, ends = [], k, a, b,
            start = Date.now(), stop = Math.min(start + TRACE_TIME, view.until || Infinity), late = false, placed = 0, step = 1;

        function place(x) {
            var y = c.at(x, deg);
            placed++;
            return { x: x, px: (x - view.x0) / kx, y: y, py: isFinite(y) ? Math.max(-1e9, Math.min(1e9, (view.y1 - y) * ky)) : NaN, k: c.piece ? c.piece(x, deg) : 0 };
        }
        function reach(a, b) {
            return c.reach ? c.reach(a.x, b.x, deg) : null;
        }
        // the pixels of a value: 1e9 for one far off below, as with no end
        function down(y) {
            return Math.max(-1e9, Math.min(1e9, (view.y1 - y) * ky));
        }
        function seen(p) {
            return p.py >= -4 && p.py <= h + 4;
        }
        // a above the view and b below it, or the other way: then a jump between them, as of tan x
        // at 90°, is all that is there. Not both below, as tan x is either side of 90°, from far
        // up: the line on up to its 90° crosses the view between them
        function across(a, b) {
            return (a.py < -4 && b.py > h + 4) || (a.py > h + 4 && b.py < -4);
        }

        // on to p from the last place, as much of it as is in the view and 4 pixels past it
        function to(p) {
            var q = last, t0 = 0, t1 = 1, top = -4, bottom = h + 4, d;
            last = p;
            if (!q) return;
            if ((q.py < top && p.py < top) || (q.py > bottom && p.py > bottom)) {
                line = null;
                return;
            }
            d = p.py - q.py;
            if (q.py < top) t0 = (top - q.py) / d;
            else if (q.py > bottom) t0 = (bottom - q.py) / d;
            if (p.py < top) t1 = (top - q.py) / d;
            else if (p.py > bottom) t1 = (bottom - q.py) / d;
            if (!line || t0 > 0) lines.push(line = [q.px + (p.px - q.px) * t0, q.py + d * t0]);
            line.push(q.px + (p.px - q.px) * t1, q.py + d * t1);
            if (t1 < 1) line = null;
        }
        // a break: the next line starts at p, or at the next place with a value
        function from(p) {
            line = null;
            last = isFinite(p.py) ? p : null;
        }
        // a stroke up and down the pixels of a to b, at least a pixel high: over r, what they
        // reach, or else over the values found between them
        function stroke(a, b, r, found) {
            var px = (a.px + b.px) / 2, ys = found.filter(function (p) { return isFinite(p.py); }).map(function (p) { return p.py; }),
                top = r ? down(r[1]) : Math.min.apply(null, ys), bottom = r ? down(r[0]) : Math.max.apply(null, ys);
            top = Math.max(-4, top - 0.5);
            bottom = Math.min(h + 4, bottom + 0.5);
            if (top < bottom) lines.push(filling([px, top, px, bottom]));
            from(b);
        }

        // what a to b is with no more values between: 'line' if it goes straight enough from one
        // to the other, 'off' if all it reaches is out of the view, else '' (r: its reach)
        function plain(a, b, r) {
            var top, bottom;
            if (!isFinite(a.py) || !isFinite(b.py) || a.k !== b.k || !r || isNaN(r[0])) return '';
            top = down(r[1]);
            bottom = down(r[0]);
            if (bottom < -4 || top > h + 4) return 'off';
            return bottom - top <= (r[2] ? 2 * Math.abs(a.py - b.py) + 2 : 1) ? 'line' : '';
        }
        // nothing to find between a and b: a plain line, out of the view, or no value at either
        function still(a, b, r) {
            return !!plain(a, b, r) || (!isFinite(a.py) && !isFinite(b.py));
        }
        // m half way from a to b on the line between them, near enough, as a smooth curve is
        function even(a, m, b, r) {
            return (r ? r[2] : a.k === m.k && m.k === b.k) && isFinite(a.py) && isFinite(m.py) && isFinite(b.py) &&
                Math.abs(m.py - (a.py + b.py) / 2) <= Math.abs(a.py - b.py) / 4 + 0.5;
        }

        // the curve from a to b, the last place a, or none; r: their reach, m: the value half way if found
        function join(a, b, depth, r, m) {
            var kind, r1, r2, m1, m2, x;
            // a value all the way that the curve's own values do not find, as the slope of sin(x²)
            // far out, which is worked out from values too close for the machine to tell apart
            if (r && r[2] && !isNaN(r[0]) && (!isFinite(a.py) || !isFinite(b.py))) return stroke(a, b, r, []);
            if (!isFinite(a.py) && !isFinite(b.py)) return from(b);
            kind = plain(a, b, r);
            if (kind === 'line') return to(b);
            if (kind === 'off') return from(b);
            x = (a.x + b.x) / 2;
            if (x === a.x || x === b.x) return end(a, b, r); // as near as the machine tells
            m = m || place(x);
            more--;
            if (even(a, m, b, r)) return to(b);
            if ((b.px - a.px < 1e-3 && (!r || (isFinite(r[0]) && isFinite(r[1])))) || depth > 60 ||
                (r && !r[2] && across(a, b))) return end(a, b, r);
            if (more <= 0 || (late = late || Date.now() > stop)) return stroke(a, b, r, [a, m, b]); // as far as there is time for
            r1 = reach(a, m);
            r2 = reach(m, b);
            if (!still(a, m, r1) && !still(m, b, r2)) { // more than a pixel shows, unless each half goes smoothly
                m1 = place((a.x + m.x) / 2);
                m2 = place((m.x + b.x) / 2);
                more -= 2;
                if (!even(a, m1, m, r1) && !even(m, m2, b, r2)) return stroke(a, b, r, [a, m1, m, m2, b]);
            }
            join(a, m, depth + 1, r1, m1);
            join(m, b, depth + 1, r2, m2);
        }

        // a break between a and b, as near together as they need to be. Where the curve has no
        // end there, the line on each side goes on to the edge of the view the way it is going.
        // Not where both have values less than a pixel apart: its reach was only too wide, as of
        // 1 over tan x at 90°, where tan x has no end but 1 over it is 0. Nor where the other side has
        // no value and the curve does not grow steeper toward it, as one ending only where its values
        // pass what numbers reach: 1/√(1 + (x/1000)²) on log scales stops at 10^157, where (x/1000)²
        // is past 10^308, going straight; its reach, worked out past them, says it may go down to 0
        function end(a, b, r) {
            var gap = b.x - a.x, p;
            // true if q, by a place with no value, goes ever steeper toward it, as ln x does by 0: over
            // the gap to it, or a hundredth of a pixel, more than over as much on from it, the way dir goes;
            // not less, where the gap is as small as numbers go and the values differ only by their rounding
            function steeper(q, dir) {
                var d = dir * Math.max(gap, kx / 100), p1 = place(q.x + d), p2 = place(q.x + 2 * d);
                return Math.abs(q.py - p1.py) > 1.2 * Math.abs(p1.py - p2.py);
            }
            if (isFinite(a.py) && isFinite(b.py) && a.k === b.k && Math.abs(a.py - b.py) <= 1) return to(b);
            if (r && !isNaN(r[0]) && !isFinite(r[1] - r[0])) ends.push({ px: (a.px + b.px) / 2, x0: a.x, x1: b.x }); // where it has no end
            if (isFinite(a.py) && seen(a) && r && !isFinite(r[0] - r[1]) && (isFinite(b.py) || steeper(a, -1))) {
                p = place(a.x - gap);
                if (p.py > a.py && r[1] === Infinity) to({ px: a.px, py: -1e9 });
                else if (p.py < a.py && r[0] === -Infinity) to({ px: a.px, py: 1e9 });
            }
            if (isFinite(b.py) && seen(b) && r && !isFinite(r[0] - r[1]) && (isFinite(a.py) || steeper(b, 1))) {
                p = place(b.x + gap);
                if (p.py > b.py && r[1] === Infinity) from({ px: b.px, py: -1e9 });
                else if (p.py < b.py && r[0] === -Infinity) from({ px: b.px, py: 1e9 });
                else return from(b);
                return to(b);
            }
            from(b);
        }

        a = place(view.x0 - kx);
        from(a);
        // out of time, the rest from value to value, as far apart as to take as long again
        for (k = 1; k <= n; k = Math.min(n, k + step) + (k === n)) {
            b = place(view.x0 + (k / 2 - 1) * kx);
            if (Date.now() <= stop) {
                join(a, b, 0, reach(a, b));
            } else {
                late = true;
                if (step === 1) step = Math.max(1, Math.ceil((n - k) * (Date.now() - start) / placed / Math.max(stop - start, TRACE_TIME / 10)));
                if (isFinite(a.py) && isFinite(b.py) && a.k === b.k) to(b);
                else from(b);
            }
            a = b;
        }
        // Two places it has no end less than 3 pixels apart, as tan x has seen from a little
        // way off, drawn each up the plot, would leave a sliver between them that comes and goes
        // as the view moves: what is between them is filled over all it reaches instead. Not two
        // sides of one, with no value between them, as 1/x has at 0 where a place it is looked at falls on it
        ends.forEach(function (q, k) {
            var p = ends[k - 1], r = p && q.px - p.px < 3 && p.x1 <= q.x0 && isFinite(c.at((p.x1 + q.x0) / 2, deg)) && c.reach(p.x0, q.x1, deg),
                top, bottom, px;
            if (!r || isNaN(r[0])) return;
            top = Math.max(-4, down(r[1]));
            bottom = Math.min(h + 4, down(r[0]));
            for (px = p.px; top < bottom && px < q.px + 0.75; px += 1.5) lines.push(filling([px, top, px, bottom]));
        });
        lines = hidden(lines);
        lines.rough = late && stop < start + TRACE_TIME;
        return lines;
    }

    // The lines that draw a curve of a parameter, as plane gives it, in a view as trace has it,
    // from its places along its range: us, the parameter of each, and qs, their x and y. As
    // trace draws a curve of x: the piece between two places halved until it is 3 pixels long
    // or less, or its middle is within 0.3 pixels of the line between them, unless what x and y
    // reach between them tells it goes straight, or out of the view. Where that is too wide to tell, as of a sum
    // of waves, whose terms may each be anywhere they reach, what their slopes reach tells how far from its ends it can be;
    // broken where it jumps or has no value, and on to the edge of the view the way it goes where
    // it has no end, as r = 1/cos θ at 90° however far away it is seen. { lines: as trace gives
    // them, pts: each place found, { u, px, py }, in order along it, for the pointer }
    function traceAlong(c, view, deg, us, qs) {
        var w = view.w, h = view.h, kx = (view.x1 - view.x0) / w, ky = h / (view.y1 - view.y0),
            more = 20000, lines = [], pts = [], line = null, last = null, slopes, piece, k, a, b;

        function clamp(n) {
            return Math.max(-1e9, Math.min(1e9, n));
        }
        function place(u, q) {
            q = q || c.at(u, deg);
            return isFinite(q[0]) && isFinite(q[1]) ? { u: u, q: q, px: clamp((q[0] - view.x0) / kx), py: clamp((view.y1 - q[1]) * ky) } : { u: u, px: NaN, py: NaN };
        }
        function reach(a, b) {
            if (slopes && fine(a) && fine(b)) return within(a, b);
            return c.reach ? c.reach(a.u, b.u, deg) : null;
        }
        function fine(p) {
            return isFinite(p.px);
        }
        function seen(p) {
            return p.px >= -4 && p.px <= w + 4 && p.py >= -4 && p.py <= h + 4;
        }
        function whole(r) {
            return r[0][2] && r[1][2];
        }
        // what x and y reach from a to b, no farther from each than their slopes there take them
        function within(a, b) {
            var d = b.u - a.u;
            return slopes.map(function (s, i) {
                var up = Math.max(0, s[1] * d), down = Math.min(0, s[0] * d), p = a.q[i], q = b.q[i];
                return [Math.min(p, q, Math.max(p + down, q - up)), Math.max(p, q, Math.min(p + up, q - down)), true];
            });
        }
        // a and b out of the view on its opposite sides: then a jump between them, as of
        // r = 1/cos θ at 90°, is all that is there
        function across(a, b) {
            return fine(a) && fine(b) && ((a.py < -4 && b.py > h + 4) || (a.py > h + 4 && b.py < -4) ||
                (a.px < -4 && b.px > w + 4) || (a.px > w + 4 && b.px < -4));
        }

        // on to p from the last place, as much of it as is in the view and 4 pixels past it
        function to(p) {
            var q = last, t0 = 0, t1 = 1, dx, dy;
            last = p;
            if (!q) return;
            dx = p.px - q.px;
            dy = p.py - q.py;
            if (![[-dx, q.px + 4], [dx, w + 4 - q.px], [-dy, q.py + 4], [dy, h + 4 - q.py]].every(function (e) {
                var t = e[1] / e[0];
                if (!e[0]) return e[1] >= 0;
                if (e[0] < 0) t0 = Math.max(t0, t);
                else t1 = Math.min(t1, t);
                return t0 <= t1;
            })) {
                line = null;
                return;
            }
            if (!line || t0 > 0) lines.push(line = [q.px + dx * t0, q.py + dy * t0]);
            line.push(q.px + dx * t1, q.py + dy * t1);
            if (t1 < 1) line = null;
        }
        function from(p) {
            line = null;
            last = fine(p) ? p : null;
        }

        // 'line' where a to b goes straight enough as what it reaches tells, 'off' where all of
        // it is out of the view, 'near' where it may go straight but is long, so the place half
        // way tells, else ''
        function plain(a, b, r) {
            var left, right, top, bottom;
            if (!fine(a) || !fine(b) || !r || isNaN(r[0][0]) || isNaN(r[1][0])) return '';
            left = clamp((r[0][0] - view.x0) / kx);
            right = clamp((r[0][1] - view.x0) / kx);
            top = clamp((view.y1 - r[1][1]) * ky);
            bottom = clamp((view.y1 - r[1][0]) * ky);
            if (right < -4 || left > w + 4 || bottom < -4 || top > h + 4) return 'off';
            if (!whole(r) || right - left > 2 * Math.abs(a.px - b.px) + 2 || bottom - top > 2 * Math.abs(a.py - b.py) + 2) return '';
            return Math.hypot(a.px - b.px, a.py - b.py) <= 3 || right - left <= 1.5 || bottom - top <= 1.5 ? 'line' : 'near';
        }

        function join(a, b, depth, r) {
            var kind = plain(a, b, r), u = (a.u + b.u) / 2, m;
            if (!kind && slopes === undefined && r && whole(r) && fine(a) && fine(b)) { // found once of each piece it starts with
                slopes = c.slopes ? c.slopes(piece[0], piece[1], deg) : null;
                if (slopes) kind = plain(a, b, r = within(a, b));
            }
            if (!fine(a) && !fine(b)) return from(b);
            if (kind === 'line') return to(b);
            if (kind === 'off') return from(b);
            if (u === a.u || u === b.u || depth > 60 || (r && !whole(r) && across(a, b))) return end(a, b, r);
            if (fine(a) && fine(b) && Math.hypot(a.px - b.px, a.py - b.py) <= 3 && !r) return to(b); // with a reach, as plain tells
            if (more <= 0) return fine(a) && fine(b) && Math.hypot(a.px - b.px, a.py - b.py) < (w + h) / 2 ? to(b) : from(b);
            if (!r && (depth > 48 || (fine(a) && fine(b) && !seen(a) && !seen(b) && Math.hypot(a.px - b.px, a.py - b.py) > (w + h) / 2 && depth > 20))) return end(a, b, r);
            m = place(u);
            more--;
            if (kind === 'near' && fine(m) && Math.hypot(m.px - (a.px + b.px) / 2, m.py - (a.py + b.py) / 2) <= 0.3) { // as straight as the pixels show
                pts.push(m);
                return to(b);
            }
            join(a, m, depth + 1, reach(a, m));
            pts.push(m);
            join(m, b, depth + 1, reach(m, b));
        }

        // a break between a and b. Where it has no end there, the line on each side goes on to
        // the edge of the view the way it is going
        function end(a, b, r) {
            var gap = b.u - a.u, endless = r && !(isFinite(r[0][1] - r[0][0]) && isFinite(r[1][1] - r[1][0])), p;
            // far on from q past p, the way q to p goes
            function past(q, p) {
                var k = 1e6 / Math.max(Math.abs(p.px - q.px), Math.abs(p.py - q.py), 1e-300);
                return { px: clamp(p.px + (p.px - q.px) * k), py: clamp(p.py + (p.py - q.py) * k) };
            }
            if (endless && fine(a) && seen(a) && fine(p = place(a.u - gap))) to(past(p, a));
            if (endless && fine(b) && seen(b) && fine(p = place(b.u + gap))) {
                from(past(p, b));
                return to(b);
            }
            from(b);
        }

        a = place(us[0], qs[0]);
        pts.push(a);
        from(a);
        for (k = 1; k < us.length; k++) {
            b = place(us[k], qs[k]);
            slopes = undefined;
            piece = [a.u, b.u];
            join(a, b, 0, reach(a, b));
            pts.push(b);
            a = b;
        }
        return { lines: lines, pts: pts };
    }

    // The lines and the shading that draw an equation or inequality of x and y, as relation gives
    // it, in a view as trace has it: { shade: where an inequality holds, each place as [px, py,
    // px, py, …] round its edge; parts: of each of its parts, { lines: [[[px, py], [px, py]], …]
    // where it is 0, fills: [[px, py, size], …] squares where it is 0 more often than the pixels
    // show, as sin x = cos y from far away } }. The view in squares 24 pixels wide, each halved
    // where its reach tells it may be 0 in it, down to 3 pixels, whose corners tell where the
    // line crosses it, between the places on its edges where it is 0. Not where it only jumps from one sign to the other, as x y = 1 does
    // across x = 0: there the middle is farther from 0 than its corners. A square it cannot be 0
    // in is wholly in an inequality or wholly out of it. Of two, 1 < x < 3, the shading where both
    // hold, each line where the other does. After as many reaches as it has pixels, the rest is
    // in squares of 3 pixels with no reach found, so it is never slow. Null where it cannot tell what it reaches, as of a function it does not know
    function contour(rel, view, deg) {
        var parts = rel.parts || [rel], kx = (view.x1 - view.x0) / view.w, ky = (view.y1 - view.y0) / view.h, size = 24,
            values = parts.map(function () { return new Map(); }), more = Math.max(100000, view.w * view.h), boxes = [], px, py,
            out = { shade: [], parts: parts.map(function () { return { lines: [], fills: [] }; }) };
        if (parts.some(function (part) { return !part.reach || !part.reach(view.x0, view.x1, view.y0, view.y1, deg); })) return null;

        // what part k reaches over the square from px, py, s wide
        function reach(k, px, py, s) {
            more--;
            return parts[k].reach(view.x0 + px * kx, view.x0 + (px + s) * kx, view.y1 - (py + s) * ky, view.y1 - py * ky, deg);
        }
        function value(k, px, py) {
            var key = py * 65536 + px, n = values[k].get(key);
            if (n === undefined) values[k].set(key, n = parts[k].at(view.x0 + px * kx, view.y1 - py * ky, deg));
            return n;
        }
        function strict(part) {
            return part.op === '<' || part.op === '>';
        }
        function inside(part, n) {
            return n * (part.op === '<' || part.op === '≤' ? -1 : 1) > 0 || (n === 0 && !strict(part));
        }
        // 1 where all a part reaches is above 0, -1 where all is below, 0 where it may be 0, NaN where it has no value
        function sign(r) {
            return !r ? 0 : isNaN(r[0]) ? NaN : r[0] > 0 ? 1 : r[1] < 0 ? -1 : 0;
        }

        // True where part k is 0 more often than the pixels show in the square from px, py, s
        // wide, r its reach: where it goes through all it reaches in less than a pixel, and in
        // less than a quarter of the square, as the change across a speck at its middle tells.
        // Or where it may go off to no end in each half of three specks of it, 1.5 pixels wide,
        // that no one line goes through: more than once a pixel, as y = tan x does from far away
        function thick(k, px, py, s, r) {
            var e = Math.min(s, 1) / 16, q = Math.min(s / 4, 1.5), cx = px + s / 2, cy = py + s / 2, t;
            function endless(x, y, d) {
                var f = reach(k, x, y, d);
                return f && !isNaN(f[0]) && !isFinite(f[1] - f[0]);
            }
            if (!r[2]) {
                return [[-1, -1], [1, -1], [0, 1]].every(function (d) {
                    var x = cx + d[0] * s / 4 - q / 2, y = cy + d[1] * s / 4 - q / 2;
                    return endless(x, y, q / 2) && endless(x + q / 2, y + q / 2, q / 2);
                });
            }
            t = reach(k, cx - e / 2, cy - e / 2, e);
            if (!t || !t[2]) return false;
            return (r[1] - r[0]) * e / (t[1] - t[0]) <= Math.min(1, s / 4);
        }

        // the square from px, py, s wide. done: of each part, its line drawn already, as filled;
        // shaded: what is shaded in it is found already
        function look(px, py, s, done, shaded) {
            var r = parts.map(function (part, k) { return reach(k, px, py, s); }), sides = r.map(sign), want;
            if (!shaded) {
                if (sides.every(function (n, k) { return n && inside(parts[k], n); })) {
                    boxes.push([px, py, s]);
                    shaded = true;
                } else {
                    shaded = sides.some(function (n, k) { return isNaN(n) || (n && !inside(parts[k], n)); });
                }
            }
            want = sides.map(function (n, k) {
                return !done[k] && n === 0 && sides.every(function (o, m) { return m === k || o === 0 || inside(parts[m], o); });
            });
            if (s >= 6) {
                want.forEach(function (on, k) {
                    if (!on || !r[k] || !thick(k, px, py, s, r[k])) return;
                    out.parts[k].fills.push([px, py, s]);
                    done = done.slice();
                    done[k] = true;
                    want[k] = false;
                    if (!shaded) boxes.push([px, py, s]);
                    shaded = true;
                });
            }
            if (shaded && !want.some(Boolean)) return;
            if (s <= 3) return pixel(px, py, s, want, shaded);
            if (s === 6 || more <= 0) return grid(px, py, s, want, shaded); // with no more reaches to find

            look(px, py, s / 2, done, shaded);
            look(px + s / 2, py, s / 2, done, shaded);
            look(px, py + s / 2, s / 2, done, shaded);
            look(px + s / 2, py + s / 2, s / 2, done, shaded);
        }

        // the square from px, py, s wide as squares 3 pixels wide, each as pixel has it
        function grid(px, py, s, want, shaded) {
            var i, j;
            for (j = 0; j < s; j += 3) {
                for (i = 0; i < s; i += 3) pixel(px + i, py + j, 3, want, shaded);
            }
        }

        // a square from px, py, s wide: the lines wanted across it, and what is shaded in it unless shaded
        function pixel(px, py, s, want, shaded) {
            var corners = parts.map(function (part, k) {
                return [value(k, px, py), value(k, px + s, py), value(k, px + s, py + s), value(k, px, py + s)];
            });
            want.forEach(function (on, k) {
                var c = corners[k], at = [], es = [], e, mid, broken;
                if (!on || !c.every(isFinite)) return;
                for (e = 0; e < 4; e++) {
                    if ((c[e] > 0) !== (c[(e + 1) % 4] > 0)) {
                        at.push(edge(px, py, s, c, e));
                        es.push(e);
                    }
                }
                if (at.length < 2) return;
                mid = parts[k].at(view.x0 + (px + s / 2) * kx, view.y1 - (py + s / 2) * ky, deg);
                if (!(Math.abs(mid) <= 2 * Math.max.apply(null, c.map(Math.abs)))) return; // a jump, not a 0
                broken = parts[k].op === '=' && (reach(k, px, py, s) || [0, 0, true])[2] === false; // a jump of an equation is no line of it: y^3 = floor(x)
                [[at[0], at[1]], [at[2], at[3]]].forEach(function (l, j) {
                    if (broken && l[1] && jumps(k, px, py, s, c, es[2 * j]) && jumps(k, px, py, s, c, es[2 * j + 1])) return;
                    if (l[1] && others(k, (l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2)) out.parts[k].lines.push(l);
                });
            });
            if (!shaded) piece(px, py, s, corners);
        }

        // true if part k jumps from one side of 0 to the other on edge e of a square, its corners c, and does not go through
        // it: however near the two sides of the change are taken, neither is near 0
        function jumps(k, px, py, s, c, e) {
            var corner = [[0, 0], [s, 0], [s, s], [0, s]], p = corner[e], q = corner[(e + 1) % 4], a = c[e], b = c[(e + 1) % 4],
                big = Math.max(Math.abs(a), Math.abs(b)), t0 = 0, t1 = 1, t, n, i;
            for (i = 0; i < 40; i++) {
                t = (t0 + t1) / 2;
                n = parts[k].at(view.x0 + (px + p[0] + (q[0] - p[0]) * t) * kx, view.y1 - (py + p[1] + (q[1] - p[1]) * t) * ky, deg);
                if (isNaN(n)) return false;
                if ((n > 0) === (a > 0)) {
                    t0 = t;
                    a = n;
                } else {
                    t1 = t;
                    b = n;
                }
            }
            return Math.min(Math.abs(a), Math.abs(b)) > big / 100;
        }

        // true if each part but k holds at px, py
        function others(k, px, py) {
            return parts.every(function (part, m) { return m === k || inside(part, part.at(view.x0 + px * kx, view.y1 - py * ky, deg)); });
        }

        // where edge e of a square s wide from px, py crosses 0, its corners c: found from its left
        // or top end, so the square beside it finds the same place
        function edge(px, py, s, c, e) {
            var corner = [[0, 0], [s, 0], [s, s], [0, s]], p = corner[e], q = corner[(e + 1) % 4], a = c[e], b = c[(e + 1) % 4], t;
            if (e > 1) {
                p = q;
                q = corner[e];
                a = b;
                b = c[e];
            }
            t = a / (a - b);
            return [px + p[0] + (q[0] - p[0]) * t, py + p[1] + (q[1] - p[1]) * t];
        }

        // the part of a square s wide from px, py that is in it, the values at its corners of each
        // part in corners: the square cut by each line in turn, a corner kept where it is in, and a
        // place put where an edge crosses out, its values there as they go along the edge
        function piece(px, py, s, corners) {
            var poly;
            if (corners.every(function (c, k) { return c.every(function (n) { return inside(parts[k], n); }); })) return boxes.push([px, py, s]); // all of it
            poly = [[0, 0], [s, 0], [s, s], [0, s]].map(function (q, e) {
                return { x: px + q[0], y: py + q[1], v: corners.map(function (c) { return c[e]; }) };
            });
            parts.forEach(function (part, k) {
                var cut = [];
                poly.forEach(function (a, e) {
                    var b = poly[(e + 1) % poly.length], inA = inside(part, a.v[k]), t;
                    if (inA) cut.push(a);
                    if (inA !== inside(part, b.v[k])) {
                        t = isFinite(a.v[k]) && isFinite(b.v[k]) ? a.v[k] / (a.v[k] - b.v[k]) : 0.5;
                        cut.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, v: a.v.map(function (n, m) { return n + (b.v[m] - n) * t; }) });
                    }
                });
                poly = cut;
            });
            if (poly.length > 2) out.shade.push([].concat.apply([], poly.map(function (q) { return [q.x, q.y]; })));
        }

        // The squares wholly shaded as few boxes: those side by side in a row joined, then those
        // rows one under the other as wide joined, so a slow machine fills a few boxes, not thousands
        function join() {
            var rows = [], tall = {}, run = null;
            boxes.sort(function (a, b) { return a[1] - b[1] || a[2] - b[2] || a[0] - b[0]; });
            boxes.forEach(function (q) {
                if (run && run.y === q[1] && run.h === q[2] && run.x1 === q[0]) run.x1 += q[2];
                else rows.push(run = { x0: q[0], x1: q[0] + q[2], y: q[1], h: q[2] });
            });
            rows.forEach(function (q) {
                var key = q.x0 + ',' + q.x1, above = tall[key];
                if (above && above.y + above.h === q.y) above.h += q.h;
                else tall[key] = q;
                if (tall[key] === q) out.shade.push(q);
            });
            out.shade = out.shade.map(function (q) { return q.x0 === undefined ? q : [q.x0, q.y, q.x1, q.y, q.x1, q.y + q.h, q.x0, q.y + q.h]; });
        }

        for (py = 0; py < view.h; py += size) {
            for (px = 0; px < view.w; px += size) look(px, py, size, [], rel.op === '=');
        }
        join();
        return out;
    }

    // A function of x to draw, written as it would be pasted: x^2 – 3, 2sin(x), y = 1/x, a x² + b.
    // Null if the text is not one. at(x, deg, exact) is its value; angles: it has a
    // function of an angle; letters: its letters of their own, in the order they come,
    // which vars holds the values of, as their sliders set them. comma: the decimal mark in use is a comma.
    // d/dx before a function is its slope: d/dx(x^2) is 2x; anywhere else it is not a function,
    // where it would be d ÷ d × x. Named, g(x) = x^2 + 1, it is g, which defs gives other boxes.
    // Inequalities in braces after it keep it to where they hold, x^2 {0 < x < 3}, {y > 0} of its
    // value, and in braces with a colon it is in pieces, {x < 0: -x, x^2}: the first whose
    // inequality holds, the last without one where none does; piece(x, deg) is which. rough: its values are found by steps.
    // With a list, y = [1, 2, 3]x, it is a curve for each of its numbers, family: all of them, the first its own
    function graph(text, comma, vars, defs) {
        var s = flat(based(chosen(ofX(text).trim().replace(HEAD, ''), comma), comma), comma), each = members(s, comma), cut, c, all;
        if (!comma && (s.match(/(^|[^a-zA-Z\s])\s*\(\s*-?[\d.]+\s*,\s*-?[\d.]+\s*\)/g) || []).length > 1) return null; // (1,2) + (3,4), of points, not 1.2 + 3.4
        if (each) {
            all = each.map(function (t) { return graph(t, comma, vars, defs); });
            if (!all.length || !all.every(Boolean)) return null;
            c = Object.assign({}, all[0], { family: all, letters: joined(all), angles: all.some(function (f) { return f.angles; }) });
            c.rough = all.some(function (f) { return f.rough; });
            return c;
        }
        cut = conditions(s, comma, vars, defs);
        if (!cut) return null;
        c = /^\{[^{}]*\}$/.test(cut.s) ? cases(cut.s.slice(1, -1), comma, vars, defs) :
            curveOf(separators(cut.s, comma), vars, defs);
        if (!c || !cut.when.length) return c;
        // a reach of it, or of its slope, kept to where the inequalities hold: none where one holds
        // nowhere, not whole where one may not hold, as it has no value there
        function within(reach) {
            return reach && function (x0, x1, deg) {
                var s = reach(x0, x1, deg), y = c.reach(x0, x1, deg), all = true;
                if (!s || !y || isNaN(s[0]) || isNaN(y[0])) return s;
                if (cut.when.some(function (w) {
                    return (w.parts || [w]).some(function (p) {
                        var q = p.reach ? p.reach(x0, x1, y[0], y[1], deg) : null, n = !q ? 0 : isNaN(q[0]) ? NaN : q[0] > 0 ? 1 : q[1] < 0 ? -1 : 0;
                        n *= /[<≤]/.test(p.op) ? -1 : 1;
                        if (!(n > 0)) all = false;
                        return isNaN(n) || n < 0;
                    });
                })) return [NaN, NaN, false];
                return all ? s : [s[0], s[1], false];
            };
        }
        return {
            at: function (x, deg, exact) {
                var y = c.at(x, deg, exact);
                return cut.when.every(function (r) { return holds(r, x, y, deg); }) ? y : NaN;
            },
            reach: within(c.reach),
            slopeReach: within(c.slopeReach),
            angles: c.angles || cut.when.some(function (r) { return r.angles; }),
            letters: joined([c].concat(cut.when)),
            rough: c.rough,
            piece: c.piece,
            cut: { // without them, and where they hold: for its area
                of: c,
                on: function (x, deg) {
                    var y = c.at(x, deg);
                    return cut.when.every(function (r) { return holds(r, x, y, deg, true); });
                }
            }
        };
    }

    // The texts the lists of s make, one for each of their numbers: y = [1, 2, 3]x is y = (1)x,
    // y = (2)x and y = (3)x; of two lists, their numbers side by side, as many as the shorter has;
    // [-2...2] is -2 to 2. Null if s has no list; none if one is not a list
    function members(s, comma, most) {
        var lists = [], find = /\[([^\[\]]*)\]/g, max = most || MAX_LIST, n = max, out = [], m, k, range, items;
        if (s.indexOf('[') < 0) return null;
        if (/[\[\]]/.test(s.replace(find, '')) || /\]\s*\[/.test(s)) return [];
        while ((m = find.exec(s))) {
            range = /^\s*(-?\d+)\s*(?:\.\.\.?|…)\s*(-?\d+)\s*$/.exec(m[1]);
            items = [];
            if (range) for (k = +range[1]; k <= +range[2] && items.length < max; k++) items.push(String(k));
            else items = apart(m[1], comma);
            if (!items.length || items.some(function (t) { return !t.trim(); })) return [];
            lists.push({ at: m.index, end: m.index + m[0].length, items: items });
            n = Math.min(n, items.length);
        }
        for (k = 0; k < n; k++) {
            out.push(lists.reduceRight(function (t, l) { return t.slice(0, l.at) + '(' + l.items[k] + ')' + t.slice(l.end); }, s));
        }
        return out;
    }

    // s with each call of a word that find finds, distance(A, B), as change(word, its parts) writes it, those inside it first;
    // null where change gives none for one
    function calls(s, find, comma, change) {
        var out = '', m, k, depth, parts, bad = false;
        while ((m = find.exec(s))) {
            depth = 0;
            for (k = m.index + m[0].length - 1; k < s.length; k++) {
                if (s.charAt(k) === '(') depth++;
                if (s.charAt(k) === ')' && !--depth) break;
            }
            parts = apart(s.slice(m.index + m[0].length, k), comma).map(function (t) {
                t = calls(t, find, comma, change);
                if (t === null) bad = true;
                return (t || '').trim();
            });
            parts = bad ? null : change(m[2].toLowerCase(), parts, m[2]);
            if (parts === null) return null;
            out += s.slice(0, m.index) + m[1] + parts;
            s = s.slice(k + 1);
        }
        return out + s;
    }

    // A function named of a letter of its own, f(t) = t^2 or g(θ) = sin(θ), written of x: f(x) = x^2, as it is drawn. Any
    // other text as it is: a(n), a sequence; r(t), polar; or one with x in it as well
    function ofX(text) {
        var m = /^(\s*([a-df-qs-wz])\s*\(\s*)([a-df-mo-wz]|θ|theta)(\s*\)\s*=(?!=))([\s\S]*)$/i.exec(String(text)), s, k, out = '';
        if (!m || m[2].toLowerCase() === m[3].toLowerCase()) return String(text);
        m[3] = m[3].length > 1 ? 'θ' : m[3];
        s = m[3] === 'θ' ? m[5].replace(/theta/gi, 'θ') : m[5];
        while (s) {
            k = NAMES.exec(s);
            if (k && k[0].toLowerCase() === 'x') return String(text);
            k = k ? k[0].length : 1;
            out += k === 1 && s.charAt(0) === m[3] ? 'x' : s.slice(0, k);
            s = s.slice(k);
        }
        return m[1] + 'x' + m[4] + out;
    }

    // s with log(8, 2), of a base after its number, as logbase(8; 2); log(1,000) is of a thousand
    function based(s, comma) {
        return /log\s*\([\s\S]*[,;]/i.test(s) ? calls(s, /()(log)\s*\(/i, comma, function (word, parts, as) {
            var all = parts.join(',');
            if (parts.length === 2 && (comma || !/^[1-9]\d{0,2},\d{3}$/.test(all))) return 'logbase(' + parts.join(';') + ')';
            return as + '(' + parts.join(comma ? ';' : ',') + ')';
        }) : s;
    }

    // if(x > 0, 1, 2), all that a box has but for braces after it, in the pieces it is: {x > 0: 1; 2}; an if in place of its
    // last part goes on with its own, and with no last part it is nowhere else. Any other text as it is
    function chosen(s, comma) {
        var out = [], rest = s.trim(), after = '', k, depth, parts;
        while (/^if\s*\(/i.test(rest)) {
            depth = 0;
            for (k = rest.indexOf('('); k < rest.length; k++) {
                if (rest.charAt(k) === '(') depth++;
                if (rest.charAt(k) === ')' && !--depth) break;
            }
            parts = apart(rest.slice(rest.indexOf('(') + 1, k), comma);
            if (parts.length < 2 || parts.length > 3 || !/^\s*(\{|$)/.test(rest.slice(k + 1)) || out.length && rest.slice(k + 1).trim()) return s;
            if (!out.length) after = rest.slice(k + 1);
            out.push(parts[0] + ':' + parts[1]);
            rest = (parts[2] || '').trim();
        }
        return out.length ? '{' + out.concat(rest || []).join(';') + '}' + after : s;
    }

    // s with the numbers of a list in place of it where a function takes them all: mean([1, 2, 4]) as mean(1; 2; 4), and
    // max([1, 2, 4]); not where max has more than the list, max([1, 2], x), which is a curve for each of its numbers
    function flat(s, comma) {
        if (s.indexOf('[') < 0) return s;
        return calls(s, LIST_WORDS, comma, function (word, parts, as) {
            if (!/^m(in|ax)$/.test(word) || parts.length === 1) {
                parts = parts.map(function (t) {
                    var each = members(t, comma, MAX_NUMBERS);
                    return each && each.length ? each.join(';') : t;
                });
            }
            return as + '(' + parts.join(';') + ')';
        });
    }

    // What a box types with the lists and points of other boxes in place of their names: lists, { a: ['1', '2'] } of
    // a = [1, 2], for the letter a anywhere, and a[2] for its second; points, { A: ['1', '2'] } of A = (1, 2), only where
    // a point is meant, as in polygon(A, B, C), circle(A, 2) and distance(A, B): anywhere else A is the value stored in it.
    // midpoint(A, B) is written as the point it is and distance(A, B) as its number. What is between quotes stays. Null if a
    // point is not named or a list has no such number
    function filled(text, comma, lists, points) {
        var bad = false, mark = comma ? ';' : ',', out, sums = /(^|[^a-z])(sum|prod|integral|integrate)\s*\(|[Σ∑∏∫]/i.test(text), sequence = /^\s*([a-z])\s*\(\s*n\s*\)\s*=/.exec(text);
        // true for a letter that is this box's own: k of sum(k^2, k, 1, 5), a of a(n) = 2a(n - 1)
        function own(c) {
            return sums && new RegExp('[,;]\\s*' + c + '\\s*[,;]').test(text) || !!sequence && sequence[1] === c;
        }
        function named(s) {
            var out = '', c, m, k;
            while (s) {
                m = PLOT_WORDS.exec(s) || NAMES.exec(s);
                c = s.charAt(0);
                if (m || !lists.hasOwnProperty(c) || own(c)) {
                    k = m ? m[0].length : 1;
                    out += s.slice(0, k);
                    s = s.slice(k);
                    continue;
                }
                m = /^.\s*\[\s*(\d+)\s*\]/.exec(s);
                if (m && !lists[c][m[1] - 1]) bad = true;
                out += m ? '(' + lists[c][m[1] - 1] + ')' : '[' + lists[c].join(mark) + ']';
                s = s.slice(m ? m[0].length : 1);
            }
            return out;
        }
        function pair(t) {
            var m = /^\(([\s\S]*)\)$/.exec(t), p = m && apart(m[1], comma);
            return p && p.length === 2 && p[0].trim() && p[1].trim() ? p : null;
        }
        out = String(text).split(/("[^"]*"|“[^”]*”)/).map(function (s, k) {
            if (k % 2) return s;
            s = calls(Object.keys(lists).length ? named(s) : s, POINT_WORDS, comma, function (word, parts, as) {
                var a, b;
                parts = parts.map(function (t, j) {
                    if (!/^[A-Z]\d*'*$/.test(t) || word === 'circle' && j) return t;
                    if (!points.hasOwnProperty(t)) bad = true;
                    return '(' + (points[t] || []).join(mark) + ')';
                });
                if (word !== 'midpoint' && word !== 'distance') return as + '(' + parts.join(mark) + ')';
                a = pair(parts[0]);
                b = parts.length === 2 && pair(parts[1]);
                if (!a || !b) return null;
                if (word === 'distance') return 'hypot((' + a[0] + ')-(' + b[0] + ');(' + a[1] + ')-(' + b[1] + '))';
                return '(((' + a[0] + ')+(' + b[0] + '))/2' + mark + '((' + a[1] + ')+(' + b[1] + '))/2)';
            });
            s = s === null ? null : flat(based(s, comma), comma);
            if (s === null) bad = true;
            return s;
        }).join('');
        return bad ? null : out;
    }

    // The list a box names, a = [1, 2, 4], b = [1...5]^2 or c = 2a: { name, items: the text of each of its numbers, letters },
    // lists and points those of other boxes; null if it is not one, or is of a name not there yet
    function listOf(text, comma, vars, lists, points) {
        var m = /^\s*([a-df-qsu-w])\s*=([^=<>≤≥]+)$/.exec(String(text)), s = m && filled(m[2], comma, lists, points),
            items = s && s.length <= MAX_PASTE * 20 && members(s.trim(), comma, MAX_NUMBERS), all;
        if (!items || !items.length) return null;
        all = items.map(function (t) { return constant(t, comma, vars, {}); });
        return all.every(Boolean) ? { name: m[1], items: items, letters: joined(all) } : null;
    }

    // The point a box names, A = (1, 2) or M = midpoint(A, B): { name, at: the text of its x and its y }, or null
    function pointOf(text, comma, lists, points) {
        var m = /^\s*([A-Z]\d*'*)\s*=([\s\S]+)$/.exec(String(text).replace(/"[^"]*"|“[^”]*”/g, ' ')), s = m && filled(m[2], comma, lists, points),
            p = s && /^\s*\(([\s\S]*)\)\s*$/.exec(s), at = p && apart(p[1], comma);
        // no longer than a list may be: the middle of a middle is twice as long each time
        return at && at.length === 2 && at[0].trim() && at[1].trim() && s.length <= MAX_PASTE * 4 ? { name: m[1], at: at } : null;
    }

    // Equations or inequalities of a list as one, x^2 + y^2 = [1, 4, 9]: an equation is 0 where any of them is, as the
    // nearest to 0 of them with the signs of all, which goes through 0 where each does; an inequality holds where any does.
    // Null of two at once, 1 < y < [2, 3], or if one is none
    function anyOf(list) {
        var op = list.length && list[0] && list[0].op, up = /[>≥]/.test(op);
        if (!list.length || !list.every(function (r) { return r && !r.parts; })) return null;
        return {
            at: function (x, y, deg) {
                var best = NaN, sign = 1, k, v;
                for (k = 0; k < list.length; k++) {
                    v = list[k].at(x, y, deg);
                    if (isNaN(v)) continue; // where one has no value, the others
                    if (op !== '=') {
                        if (isNaN(best) || (up ? v > best : v < best)) best = v;
                    } else {
                        if (v < 0) sign = -sign;
                        if (isNaN(best) || Math.abs(v) < best) best = Math.abs(v);
                    }
                }
                return op === '=' ? sign * best : best; // NaN where none has a value
            },
            reach: function (x0, x1, y0, y1, deg) {
                var all = list.map(function (r) { return r.reach(x0, x1, y0, y1, deg); }), whole, over, low = Infinity, high = Infinity, sign = 1, none;
                if (!all.every(Boolean)) return null;
                none = all.filter(function (r) { return isNaN(r[0]); }).length;
                if (none === all.length) return [NaN, NaN, false];
                if (none) return [-Infinity, Infinity, false];
                whole = all.every(function (r) { return r[2]; });
                if (op !== '=') {
                    return [0, 1].map(function (k) { return Math[up ? 'max' : 'min'].apply(null, all.map(function (r) { return r[k]; })); }).concat(whole);
                }
                over = all.filter(function (r) { return r[0] <= 0 && r[1] >= 0; });
                all.forEach(function (r) {
                    var small = Math.min(Math.abs(r[0]), Math.abs(r[1])), big = Math.max(Math.abs(r[0]), Math.abs(r[1]));
                    if (over.indexOf(r) < 0) {
                        low = Math.min(low, small);
                        if (r[1] < 0) sign = -sign;
                    }
                    high = Math.min(high, big);
                });
                if (!over.length) return sign > 0 ? [low, high, whole] : [-high, -low, whole];
                if (over.length === 1 && Math.max(-over[0][0], over[0][1]) <= low) return sign > 0 ? [over[0][0], over[0][1], whole] : [-over[0][1], -over[0][0], whole];
                return [-high, high, whole];
            },
            op: op,
            angles: list.some(function (r) { return r.angles; }),
            letters: joined(list)
        };
    }

    // Curves of a parameter of a list as one, r = [1, 2, 3]cos(θ): one after another along its parameter, with a stretch of
    // none between them. shown(u, deg) is the parameter of its own curve
    function inTurn(list) {
        if (!list.length || !list.every(Boolean)) return null;
        // where each starts, how long it is and what its own parameter is there
        function places(deg) {
            var ends = list.map(function (c) { return c.range(deg); }), gap = 0.05 * Math.max.apply(null, ends.map(function (e) { return e[1] - e[0]; })), at = ends[0][0];
            return ends.map(function (e) {
                var p = { at: at, to: at + e[1] - e[0], own: e[0] };
                at = p.to + gap;
                return p;
            });
        }
        function find(u, deg) {
            var all = places(deg), k;
            for (k = 0; k < all.length; k++) if (u >= all[k].at && u <= all[k].to) return { k: k, less: all[k].at - all[k].own };
            return null;
        }
        return {
            kind: list[0].kind,
            at: function (u, deg) {
                var f = find(u, deg);
                return f ? list[f.k].at(u - f.less, deg) : [NaN, NaN];
            },
            range: function (deg) {
                var all = places(deg);
                return [all[0].at, all[all.length - 1].to];
            },
            reach: function (u0, u1, deg) {
                var f = find(u0, deg), g = find(u1, deg);
                return f && g && f.k === g.k ? list[f.k].reach(u0 - f.less, u1 - f.less, deg) : null;
            },
            // u, or from a stretch of none the nearest place on the way dir goes, 1 or -1: a trace goes on along the next
            onward: function (u, dir, deg) {
                var all = places(deg), k = 0;
                if (find(u, deg)) return u;
                while (k < all.length - 1 && all[k].at < u) k++; // the one after it
                return dir > 0 || !k ? all[k].at : all[k - 1].to;
            },
            shown: function (u, deg) {
                var f = find(u, deg);
                return f ? u - f.less : u;
            },
            angles: list.some(function (c) { return c.angles; }),
            letters: joined(list)
        };
    }

    // The chances of whole numbers, a dot at each: binomialdist(20, 0.3), of so many tries each of that chance, and
    // poissondist(6), of a mean. A sequence, as sequence gives one, whose terms are P(0), P(1) and on; null if it is not one
    function chances(text, comma, vars, defs) {
        var m = /^\s*(?:y\s*=\s*)?(binomialdist|poissondist)\s*\(([\s\S]*)\)\s*$/i.exec(String(text)), two = m && /^b/i.test(m[1]),
            of = m ? apart(m[2], comma).map(function (t) { return constant(t, comma, vars, defs); }) : [], kept = null;
        if (!m || of.length !== (two ? 2 : 1) || !of.every(Boolean)) return null;
        function terms(deg) {
            var a = of.map(function (c) { return c.at(0, deg); }), key = a.join(), list = [], n, last, sum = 0;
            if (kept && kept.key === key) return kept.r;
            last = two ? a[0] : Math.ceil(a[0] + 8 * Math.sqrt(a[0]) + 5);
            if (last >= 0 && last < 10000 && last === Math.floor(last) && (two ? a[1] >= 0 && a[1] <= 1 : a[0] >= 0)) {
                for (n = 0; n <= last; n++) { // by their logarithms: 0.5^2000 is too small for the machine, its chances are not
                    if (n) sum += two ? Math.log((last - n + 1) / n) : -Math.log(n);
                    list.push(+Math.exp(sum + times(n, Math.log(two ? a[1] : a[0])) + (two ? times(last - n, Math.log(1 - a[1])) : -a[0])).toPrecision(12));
                }
            }
            kept = { key: key, r: { from: 0, list: list, stop: null } };
            return kept.r;
        }
        function times(n, log) { // 0 × ln 0 of 0⁰
            return n ? n * log : 0;
        }
        return {
            kind: 'seq',
            name: 'P',
            chance: true,
            at: function (n, deg) {
                var y = terms(deg).list[n];
                return y === undefined ? [NaN, NaN] : [n, y];
            },
            range: function (deg) { return [0, Math.max(0, terms(deg).list.length - 1)]; },
            terms: terms,
            angles: false,
            letters: joined(of)
        };
    }

    // An expression read as the graph reads it, its letters each a number of its own: what
    // parse gives, for others to work out in their own way, as with complex numbers; null if
    // the text is not one, or stops before its end
    function tree(text, comma) {
        var s = separators(String(text).trim(), comma), toks = s.length <= MAX_PASTE && tokens(s, null, true), t = toks && parse(toks);
        return t && complete(t) && !toks.some(function (k) { return k.t === 'fn' && /^(sum|prod|int)$/.test(k.v); }) ? t : null;
    }

    // the name of the function a box makes, g of g(x) = x^2 + 1, or null
    function named(text) {
        var m = /^\s*([a-df-wz])\s*\(\s*x\s*\)\s*=/i.exec(ofX(text));
        return m ? m[1].toLowerCase() : null;
    }

    // the letters of things that relation, graph or plane give, each once, in the order they come
    function joined(list) {
        var out = [];
        list.forEach(function (c) {
            c.letters.forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
        });
        return out;
    }

    // The inequalities in braces at the end of s, as relation reads them: x^2 {0 < x < 3},
    // {x > 0}{y < 4}. { s: what is before them, when: the inequalities }; null if one is not an
    // inequality. Braces with a colon are pieces, not that
    function conditions(s, comma, vars, defs, polar) {
        var when = [], m, r;
        while ((m = /\{([^{}:]*)\}\s*$/.exec(s)) && m.index > 0) {
            r = relation(m[1], comma, vars, defs, polar);
            if (!r || r.op === '=') return null;
            when.unshift(r);
            s = s.slice(0, m.index).trim();
        }
        return { s: s, when: when };
    }

    // the parts of s between its marks that are not in brackets: a comma or ;, only ; with the comma in use
    function apart(s, comma) {
        var out = [], depth = 0, from = 0, k, c;
        for (k = 0; k < s.length; k++) {
            c = s.charAt(k);
            if (c === '(' || c === '[') depth++;
            if (c === ')' || c === ']') depth--;
            if (!depth && (c === ';' || (c === ',' && !comma))) {
                out.push(s.slice(from, k));
                from = k + 1;
            }
        }
        out.push(s.slice(from));
        return out;
    }

    // A function in pieces, x < 0: -x, x^2 as written in its braces: each an inequality, a colon
    // and its function, the last maybe a function alone; an inequality alone is 1 where it holds.
    // Its value is of the first piece whose inequality holds at x, else of the last alone, else none
    function cases(s, comma, vars, defs) {
        var parts = apart(s, comma), list = [], all = [];
        parts.forEach(function (part, k) {
            var colon = part.indexOf(':'), when = colon < 0 ? null : relation(part.slice(0, colon), comma, vars, defs),
                then = colon < 0 ? part : part.slice(colon + 1), c;
            if (list === null) return;
            if (colon < 0 && /[<>≤≥]/.test(part)) {
                when = relation(part, comma, vars, defs);
                then = '1';
            }
            c = then.trim() && curveOf(separators(then.trim(), comma), vars, defs);
            if (!c || (colon > -1 && (!when || when.op === '=')) || (colon < 0 && !when && k < parts.length - 1) || (when && when.op === '=')) {
                list = null;
                return;
            }
            list.push({ when: when, c: c });
            all.push(c);
            if (when) all.push(when);
        });
        if (!list || !list.length) return null;
        function piece(x, deg) {
            var k;
            for (k = 0; k < list.length; k++) if (!list[k].when || holds(list[k].when, x, NaN, deg)) return k;
            return -1;
        }
        function at(x, deg, exact) {
            var k = piece(x, deg);
            return k < 0 ? NaN : list[k].c.at(x, deg, exact);
        }
        return {
            at: at,
            cut: { of: { at: at }, on: function (x, deg) { return list.some(function (p) { return !p.when || holds(p.when, x, NaN, deg, true); }); } }, // for its area
            piece: piece,
            angles: all.some(function (c) { return c.angles; }),
            letters: joined(all),
            rough: all.some(function (c) { return c.rough; })
        };
    }

    // the slope of a curve as a curve of its own; d times over, for f″
    function derived(c, d) {
        if (!d) return c;
        return derived({
            at: function (x, deg) { return slope(c, x, deg); },
            reach: c.slopeReach,
            angles: c.angles,
            letters: c.letters,
            rough: true
        }, d - 1);
    }

    // true unless s starts with a bracket that a sum goes on from: (x^2) + 1, not (x + 1)(x – 1)
    function allOf(s) {
        var depth = 0, k;
        if (s.charAt(0) !== '(') return true;
        for (k = 0; k < s.length; k++) {
            if (s.charAt(k) === '(') depth++;
            if (s.charAt(k) === ')' && !--depth) return !/^\s*[+\-–−]/.test(s.slice(k + 1));
        }
        return true; // left open, as a paste can
    }

    function curveOf(s, vars, defs) { // longer than a paste with the numbers of a list in it
        var d = /^d\s*\/\s*dx\s*/.exec(s), of = d && curveOf(s.slice(d[0].length), vars, defs),
            toks = !d && !/d\s*\/\s*dx/.test(s) && s.length <= MAX_PASTE * 20 && tokens(s, null, true, defs), tree = toks && parse(toks), letters = [];
        if (d) {
            if (!allOf(s.slice(d[0].length))) return null; // d/dx(x^2) + 1 is not the slope of all of it
            return of && derived(of, 1);
        }
        if (!tree || !complete(tree)) return null;
        toks.forEach(function (t) {
            if (t.p && !t.bound && letters.indexOf(t.v) < 0) letters.push(t.v);
            if (t.of) t.of.letters.forEach(function (k) { if (letters.indexOf(k) < 0) letters.push(k); });
        });
        return {
            at: function (x, deg, exact) { return valueAt(tree, x, deg, exact, vars); },
            reach: function (x0, x1, deg) { return reachOf(tree, x0, x1, deg, vars); },
            slopeReach: function (x0, x1, deg) { return slopeReachOf(tree, x0, x1, deg, vars); },
            angles: angular(tree),
            letters: letters,
            rough: rough(tree)
        };
    }

    // An equation of x and y to draw, as x^2 + y^2 = 25, x = 3 or x = y^2: where its two sides are
    // equal; or an inequality, y < x^2, x^2 + y^2 <= 9, where it is true. Null if the text is not
    // one, as y = 2x is a function of x instead, which graph gives. at(x, y, deg) is the left side
    // less the right; op is =, <, >, ≤ or ≥ (<= and >= as typed); angles and letters as of graph.
    // Two inequalities the same way, 1 < x < 3 or 0 < x^2 + y^2 <= 9, are both: parts holds each,
    // the first less the middle and the middle less the last, and op is 'and'. Inequalities in
    // braces after it keep it to where they hold, x^2 + y^2 = 25 {y > 0}: none (NaN) elsewhere
    // circle((1, 2), 3), a circle of its middle and its radius, is read as its equation. polar: of r and θ, as polarRelation
    function relation(text, comma, vars, defs, polar) {
        var each = members(String(text), comma), cut, r;
        if (each) return anyOf(each.map(function (t) { return relation(t, comma, vars, defs, polar); }));
        cut = conditions(circled(String(text).trim(), comma), comma, vars, defs, polar);
        if (!cut || !cut.when.length) return cut && relationOf(cut.s, comma, vars, defs, polar);
        r = relationOf(cut.s, comma, vars, defs, polar);
        if (!r) return null;
        (r.parts || [r]).forEach(function (part) {
            var at = part.at, reach = part.reach;
            part.at = function (x, y, deg) {
                return cut.when.every(function (w) { return holds(w, x, y, deg); }) ? at(x, y, deg) : NaN;
            };
            // none where one of them holds nowhere; where one may not hold, maybe 0, as it may have no value there
            part.reach = function (x0, x1, y0, y1, deg) {
                var s = reach(x0, x1, y0, y1, deg), all = true;
                if (!s || isNaN(s[0])) return s;
                if (cut.when.some(function (w) {
                    return (w.parts || [w]).some(function (p) {
                        var q = p.reach(x0, x1, y0, y1, deg), n = !q ? 0 : isNaN(q[0]) ? NaN : q[0] > 0 ? 1 : q[1] < 0 ? -1 : 0;
                        n *= /[<≤]/.test(p.op) ? -1 : 1;
                        if (!(n > 0)) all = false;
                        return isNaN(n) || n < 0;
                    });
                })) return [NaN, NaN, false];
                return all ? s : [Math.min(s[0], 0), Math.max(s[1], 0), false];
            };
        });
        r.angles = r.angles || cut.when.some(function (w) { return w.angles; });
        r.letters = joined([r].concat(cut.when));
        return r;
    }

    // (x – (h))^2 + (y – (k))^2 = (r)^2 of circle((h, k), r), with what comes after it; any other text as it is
    function circled(s, comma) {
        var m = /^circle\s*\(\s*\(/i.exec(s), depth = 0, k, parts, mid;
        if (!m) return s;
        for (k = s.indexOf('('); k < s.length; k++) {
            if (s.charAt(k) === '(') depth++;
            if (s.charAt(k) === ')' && !--depth) break;
        }
        if (!/^\)\s*(\{|$)/.test(s.slice(k))) return s; // nor circle(…) + 1
        parts = apart(s.slice(s.indexOf('(') + 1, k), comma);
        mid = parts.length === 2 && /^\s*\(([\s\S]*)\)\s*$/.exec(parts[0]);
        mid = mid && apart(mid[1], comma);
        if (!mid || mid.length !== 2 || !mid.concat(parts[1]).every(function (t) { return t.trim(); })) return s;
        return '(x-(' + mid[0] + '))^2+(y-(' + mid[1] + '))^2=(' + parts[1] + ')^2' + s.slice(k + 1);
    }

    // An equation or inequality of r and θ (typed θ or theta) that plane does not take, not being r = of θ:
    // r^2 = 4cos(2θ), θ = π/4, r < 1 + cos(θ), 1 < r < 3 {0 < θ < π}. As relation gives one, of the places x, y whose
    // distance from 0 is r, never below 0, and whose angle is θ, from 0 up to a turn; θ = π/4 alone is the whole line.
    // Null if the text is not one, as where r is a slider's, x^2 + y^2 = r^2
    function polarRelation(text, comma, vars, defs) {
        var s = String(text).trim(), each = members(s, comma), m, c, r;
        if (each) return anyOf(each.map(function (t) { return polarRelation(t, comma, vars, defs); }));
        if (!/θ|theta|(^|[^a-z])r([^a-z]|$)/i.test(s)) return null;
        s = s.replace(/θ|theta/gi, 't');
        m = /θ|theta/i.test(text) && /^t\s*=([^=<>≤≥{}]+)$/.exec(s);
        c = m && constant(m[1], comma, vars, defs);
        if (c) {
            return {
                at: function (x, y, deg) {
                    var a = c.at(0, deg);
                    return y * UNARY.cos.f(a, deg) - x * UNARY.sin.f(a, deg);
                },
                reach: function () { return null; },
                op: '=',
                angles: false,
                letters: c.letters
            };
        }
        r = relation(s, comma, vars, defs, true);
        if (r) r.angles = false; // its angle is no x: the view stays as it is in Deg
        return r;
    }

    // An expression of numbers and sliders' letters alone, with no x: { at(x, deg), letters }, or null
    function constant(text, comma, vars, defs) {
        var toks = String(text).trim() && text.length <= MAX_PASTE * 20 && tokens(separators(String(text).trim(), comma), null, 2, defs), tree;
        if (!toks || toks.some(function (t) { return t.t === 'const' && (t.v === 'x' || t.v === 'y') || /^(normal|t)dist$/.test(t.name); })) return null;
        tree = parse(toks);
        if (!tree || !complete(tree)) return null;
        return {
            at: function (x, deg) { return valueAt(tree, 0, deg, false, vars); },
            letters: joined([{ letters: toks.filter(function (t) { return t.p && !t.bound; }).map(function (t) { return t.v; }) }]
                .concat(toks.filter(function (t) { return t.of; }).map(function (t) { return t.of; })))
        };
    }

    // The value of a letter as a box gives it: a = 3, b = 2a + 1. { name, at(x, deg), letters: those it is of }, or null.
    // Not of r and t, which r = 2 and (cos t, sin t) have, nor of itself
    function valued(text, comma, vars, defs) {
        var m = /^\s*([a-df-qsu-w])\s*=([^=<>≤≥]+)$/.exec(String(text)), c = m && constant(m[2], comma, vars, defs);
        if (!c || c.letters.indexOf(m[1]) > -1) return null;
        c.name = m[1];
        return c;
    }

    function relationOf(text, comma, vars, defs, polar) {
        var s = separators(String(text).trim(), comma), ops = s.match(/<=|>=|=<|=>|[<>≤≥=]/g), sides,
            letters = [], trees, xy = false, names;
        if (!ops || ops.length > 2 || s.length > MAX_PASTE || /d\s*\/\s*dx/.test(s)) return null;
        names = ops.map(function (op) { return { '<=': '≤', '=<': '≤', '>=': '≥', '=>': '≥' }[op] || op; });
        if (ops.length === 2 && !(/[<≤]/.test(names[0]) && /[<≤]/.test(names[1]) || /[>≥]/.test(names[0]) && /[>≥]/.test(names[1]))) return null;
        sides = s.split(/<=|>=|=<|=>|[<>≤≥=]/);
        trees = sides.map(function (side) {
            var toks = side.trim() && tokens(side, null, 2, defs), tree;
            if (toks && polar) {
                toks = toks.map(function (t) {
                    if (t.t !== 'const' || !t.p || t.bound || t.v !== 'r' && t.v !== 't') return t;
                    xy = true;
                    return { t: 'const', v: t.v === 'r' ? 'ρ' : 'θ' };
                });
            }
            tree = toks && parse(toks);
            if (!tree || !complete(tree)) return null;
            toks.forEach(function (t) {
                if (t.p && !t.bound && letters.indexOf(t.v) < 0) letters.push(t.v);
                if (t.of) t.of.letters.forEach(function (k) { if (letters.indexOf(k) < 0) letters.push(k); });
                if (t.t === 'const' && (t.v === 'x' || t.v === 'y')) xy = true;
            });
            return tree;
        });
        if (!trees.every(Boolean) || !xy) return null;
        function less(a, b) {
            return function (x, y, deg) { return valueAt(trees[a], x, deg, false, vars, y) - valueAt(trees[b], x, deg, false, vars, y); };
        }
        // what the left side less the right reaches over x0 to x1 and y0 to y1, as reachOf has it
        function lessReach(a, b) {
            return function (x0, x1, y0, y1, deg) {
                var l = reachOf(trees[a], x0, x1, deg, vars, y0, y1), r = l && reachOf(trees[b], x0, x1, deg, vars, y0, y1);
                if (!l || !r) return null;
                if (isNaN(l[0]) || isNaN(r[0])) return [NaN, NaN, false];
                l = [l[0] - r[1], l[1] - r[0], l[2] && r[2]];
                return isNaN(l[0]) || isNaN(l[1]) ? [-Infinity, Infinity, false] : isFinite(l[0]) && isFinite(l[1]) ? l : [l[0], l[1], false];
            };
        }
        if (ops.length === 2) {
            return {
                parts: [{ at: less(0, 1), reach: lessReach(0, 1), op: names[0] }, { at: less(1, 2), reach: lessReach(1, 2), op: names[1] }],
                op: 'and',
                angles: trees.some(angular),
                letters: letters
            };
        }
        return {
            at: less(0, 1),
            reach: lessReach(0, 1),
            op: names[0],
            angles: angular(trees[0]) || angular(trees[1]),
            letters: letters
        };
    }

    // How far into an inequality x, y is, more than 0 inside it and less outside: the difference
    // of its sides, the way that it holds; the least of its parts', for both of two. Of an
    // equation, how far it is on the side where its difference is of the sign side. NaN where
    // it has no value
    function within(rel, x, y, deg, side) {
        var parts = rel.parts || [rel], least = Infinity, k, v;
        for (k = 0; k < parts.length; k++) {
            v = parts[k].at(x, y, deg) * (parts[k].op === '=' ? side || 1 : /[<≤]/.test(parts[k].op) ? -1 : 1);
            if (isNaN(v)) return NaN;
            if (v < least) least = v;
        }
        return least;
    }

    // true where x, y is in an inequality, on its line too for ≤ and ≥, or a hair off it; sharp: not a hair past its line
    function holds(rel, x, y, deg, sharp) {
        var parts = rel.parts || [rel];
        return parts.every(function (p) {
            var v = p.at(x, y, deg) * (/[<≤]/.test(p.op) ? -1 : 1);
            return sharp ? v >= 0 : v > 0 || (v >= -1e-9 && p.op !== '<' && p.op !== '>') || Math.abs(v) <= 1e-12;
        });
    }

    // A curve of its own parameter: polar, r = 2sin(3θ), its r at each angle θ (typed θ, theta or
    // t), or parametric, (cos t, sin t), x and y at each t; t and θ go once round, 0 to 2π in the
    // unit of angles, unless {from, to} follows: r = θ {0, 6π}. Null if the text is not one, as
    // (3, 4) is a point instead; the range as an inequality too, {0 < θ < π}. at(t, deg) is [x, y]; range(deg) is [from, to]; kind is polar
    // or param; letters and angles as of graph. In the comma's place a ; with the comma in use
    function plane(text, comma, vars, defs) {
        var s = String(text).trim().replace(/θ|theta/gi, 't'), mark = comma ? ';' : /[,;]/, ends = /\{([^{}]*)\}\s*$/.exec(s),
            letters = [], polar = /^r\s*(\(\s*t\s*\))?\s*=/i.exec(s), parts, trees, found = false, range, moves = false, full = [2 * PI, 360, 400], each = members(s, comma), settled = null;
        if (each) return inTurn(each.map(function (t) { return plane(t, comma, vars, defs); }));
        if (s.length > MAX_PASTE) return null;
        if (ends) {
            range = (/^([^<>≤≥]+)(?:<=?|≤)\s*t\s*(?:<=?|≤)([^<>≤≥=]+)$/.exec(ends[1]) || [null].concat(split(ends[1]))).slice(1).map(function (part) {
                return constant(part, comma, vars, defs);
            });
            if (range.length !== 2 || !range.every(Boolean)) return null;
            if (range.some(function (c) { return c.letters.indexOf('t') > -1 || c.letters.indexOf('r') > -1; })) return null; // not of its own parameter
            letters = joined(range); // {0, a}: as far as its slider goes
            moves = letters.length > 0;
            if (!moves && !(isFinite(range[0].at(0, 0)) && isFinite(range[1].at(0, 0)) && range[0].at(0, 0) < range[1].at(0, 0))) return null;
            s = s.slice(0, ends.index).trim();
        }
        if (polar) parts = [s.slice(polar[0].length)];
        else if (/^\(.*\)$/.test(s) && whole(s)) parts = split(s.slice(1, -1));
        if (!parts || parts.length !== (polar ? 1 : 2)) return null;
        trees = parts.map(function (part) {
            var toks = part.trim() && tokens(separators(part, comma), null, true, defs), tree;
            if (!toks || toks.some(function (t) { return t.t === 'const' && t.v === 'x' && !t.p; })) return null;
            toks = toks.map(function (t) {
                if (t.t !== 'const' || t.v !== 't' || !t.p) return t;
                found = true;
                return { t: 'const', v: 'x' }; // the parameter, as x is of a function
            });
            tree = parse(toks);
            if (!tree || !complete(tree)) return null;
            toks.forEach(function (t) {
                if (t.p && !t.bound && letters.indexOf(t.v) < 0) letters.push(t.v);
                if (t.of) t.of.letters.forEach(function (k) { if (letters.indexOf(k) < 0) letters.push(k); });
            });
            return tree;
        });
        if (!trees.every(Boolean) || !found && !polar) return null; // r = 2 is a circle, the same at every angle
        // the trees with the sliders' letters at their values now: found again only as one of them or the unit changes
        function now(deg) {
            var k, same = settled && settled.deg === deg;
            for (k = 0; same && k < letters.length; k++) same = settled.at[k] === (vars && vars[letters[k]]);
            if (same) return settled.trees;
            settled = { deg: deg, at: letters.map(function (v) { return vars && vars[v]; }) };
            settled.trees = trees.map(function (tree) {
                return settle(tree, function (v) { return vars && typeof vars[v] === 'number' ? vars[v] : 1; }, deg || 0);
            });
            return settled.trees;
        }
        return {
            kind: polar ? 'polar' : 'param',
            at: function (t, deg) {
                var r;
                if (!polar) return [valueAt(now(deg)[0], t, deg, false, vars), valueAt(now(deg)[1], t, deg, false, vars)];
                r = valueAt(now(deg)[0], t, deg, false, vars);
                t *= 2 * PI / full[deg || 0];
                return [r * Math.cos(t), r * Math.sin(t)];
            },
            range: function (deg) {
                var from, to;
                if (!range) return [0, full[deg || 0]];
                from = range[0].at(0, 0);
                to = range[1].at(0, 0);
                return isFinite(from) && isFinite(to) ? [from, Math.max(from, to)] : [0, 0]; // none of it where a slider is before its start
            },
            // what x and y reach as the parameter goes from u0 to u1: [of x, of y], as reachOf has them
            reach: function (u0, u1, deg) {
                var r, k, turn;
                function of(tree, a, b, d) {
                    return reachOf(tree, a, b, d, vars);
                }
                function times(s, t) {
                    return s && t && reachOf({ t: 'bin', op: '×', l: { t: 'r', r: s }, r: { t: 'r', r: t } });
                }
                if (!polar) {
                    r = [of(now(deg)[0], u0, u1, deg), of(now(deg)[1], u0, u1, deg)];
                    return r[0] && r[1] ? r : null;
                }
                r = of(now(deg)[0], u0, u1, deg);
                k = 2 * PI / full[deg || 0];
                turn = { t: 'const', v: 'x' };
                r = [times(r, of({ t: 'fn', key: 'cos', arg: turn, deg: 0 }, u0 * k, u1 * k, 0)), times(r, of({ t: 'fn', key: 'sin', arg: turn, deg: 0 }, u0 * k, u1 * k, 0))];
                return r[0] && r[1] ? r : null;
            },
            // what the slopes of x and y reach there, as the parameter goes on: [of x, of y], null unless it is smooth all the way
            slopes: function (u0, u1, deg) {
                var k = 2 * PI / full[deg || 0], turn = { t: 'bin', op: '×', l: { t: 'const', v: 'x' }, r: { t: 'num', v: k } }, r;
                r = (polar ? ['cos', 'sin'].map(function (key) {
                    return { t: 'bin', op: '×', l: now(deg)[0], r: { t: 'fn', key: key, arg: turn, deg: 0 } };
                }) : now(deg)).map(function (tree) { return slopeReachOf(tree, u0, u1, deg, vars); });
                return r.every(function (s) { return s && s[2] && isFinite(s[0]) && isFinite(s[1]); }) ? r : null;
            },
            angles: trees.some(angular),
            letters: letters
        };

        // the parts of s between its marks that are not in brackets
        function split(s) {
            var out = [], depth = 0, from = 0, k, c;
            for (k = 0; k < s.length; k++) {
                c = s.charAt(k);
                if (c === '(') depth++;
                if (c === ')') depth--;
                if (!depth && (typeof mark === 'string' ? c === mark : mark.test(c))) {
                    out.push(s.slice(from, k));
                    from = k + 1;
                }
            }
            out.push(s.slice(from));
            return out;
        }
        // true if the bracket that s starts with closes at its end
        function whole(s) {
            var depth = 0, k;
            for (k = 0; k < s.length; k++) {
                if (s.charAt(k) === '(') depth++;
                if (s.charAt(k) === ')' && !--depth) return k === s.length - 1;
            }
            return false;
        }
    }

    // A sequence: a(n) = a(n – 1) × 1.05, each term of the ones before it, with its first ones in
    // braces after it, {a(1) = 100}, as a polar curve has its range; a(n) = a(n – 1) + a(n – 2)
    // {a(1) = 1, a(2) = 1}; or a(n) = 2n + 1, of n alone. Its name is a lowercase letter, any but x,
    // e and i: a letter followed by (n), (n – 1) and on to (n – 9) is a sequence's, while the same
    // letter alone is a slider's, as a in a(n) = a(n – 1) + a. n goes from the first term given, or
    // 1, for 50 terms, or as two numbers in the braces say, {1, 100}, up to 10000 of them; the first
    // terms given may be of sliders. Null if the text is not one, as of another sequence's terms.
    // kind: 'seq'; name; at(n, deg) is [n, a(n)], none but at a whole n it has; range(deg) is
    // [from, to]; terms(deg) is { from, list: the terms from n = from, NaN where one has no value,
    // stop: where they stop and why, { n, why: 'large' too large a term, 'none' one of no value that
    // the next are of, 'before' one of a term before the first given, need, or 'many' more than
    // 10000 }, or null }; letters and angles as of graph
    function sequence(text, comma, vars, defs) {
        var s = String(text).trim(), head = /^([a-df-hj-wyz])\s*\(\s*n\s*\)\s*=\s*/.exec(s),
            name, groups = [], m, starts = {}, ends = [], letters = [], toks = [], back = 0, from, to, first, tree, kept = null, ok = true;
        if (!head || s.length > MAX_PASTE) return null;
        name = head[1];
        s = s.slice(head[0].length);
        while ((m = /\{([^{}]*)\}\s*$/.exec(s)) && groups.length < 2) {
            groups.unshift(m[1]);
            s = s.slice(0, m.index).trim();
        }
        if (/[{}]/.test(s)) return null;
        // each part of the braces: a first term, a(1) = 100, or an end of n
        groups.forEach(function (g) {
            apart(g, comma).forEach(function (part) {
                var t = /^\s*([a-z])\s*\(\s*(-?\d+)\s*\)\s*=(.*)$/.exec(part), tree;
                if (t) {
                    tree = t[1] === name && !starts.hasOwnProperty(t[2]) && readOf(t[3]);
                    if (!tree) ok = false;
                    else starts[+t[2]] = tree;
                } else {
                    tree = readOf(part, true);
                    if (!tree) ok = false;
                    else ends.push(valueAt(tree, 0, 0));
                }
            });
        });
        if (!ok || (ends.length !== 0 && ends.length !== 2)) return null;
        if (ends.length && !(ends.every(function (e) { return e === Math.floor(e) && Math.abs(e) <= 1e9; }) && ends[0] <= ends[1])) return null;
        // the terms: a(n – k) stands in for each of those before, a letter's own name for the rest of it
        m = /([a-zA-Z]+)\s*\(\s*n\s*(?:([-−–])\s*(\d+)\s*)?\)/g;
        first = 0;
        s.replace(m, function (all, word, minus, k, at) {
            if (!ok || word.length > 1 || (defs && defs.hasOwnProperty(word.toLowerCase()) && word !== name)) return all; // sin(n), or a function named
            if (word !== name || !minus || +k < 1 || +k > 9) {
                ok = false; // another sequence's, or its own term n, of itself
                return all;
            }
            ok = piece(s.slice(first, at));
            toks.push({ t: 'const', v: '#' + k, p: true }); // a letter of its own, which the slider's never is
            back = Math.max(back, +k);
            first = at + all.length;
            return all;
        });
        if (!ok || !piece(s.slice(first))) return null;
        tree = parse(toks);
        if (!tree || !complete(tree)) return null;
        first = Object.keys(starts).map(Number).sort(function (a, b) { return a - b; });
        from = ends.length ? ends[0] : first.length ? first[0] : 1;
        to = ends.length ? ends[1] : from + 49;
        return {
            kind: 'seq',
            name: name,
            at: function (n, deg) {
                var r = terms(deg), y = n === Math.floor(n) && n >= r.from ? r.list[n - r.from] : undefined;
                return y === undefined ? [NaN, NaN] : [n, y];
            },
            range: function () { return [from, to]; },
            terms: terms,
            angles: angular(tree) || first.some(function (k) { return angular(starts[k]); }),
            letters: letters
        };

        // the terms as the sliders are now, kept while they and the unit stay
        function terms(deg) {
            var key = [deg].concat(letters.map(function (k) { return vars && vars[k]; })).join(), scope = Object.create(vars || {}),
                values = {}, list = [], stop = null, low = back ? Math.min(from, first.length ? first[0] : from) : from, n, k, y, top;
            if (kept && kept.key === key) return kept.r;
            top = Math.min(to, low + 99999, from + 9999);
            for (n = low; n <= top && !stop; n++) {
                if (starts.hasOwnProperty(n)) {
                    y = valueAt(starts[n], 0, deg, false, vars);
                } else {
                    for (k = 1; k <= back; k++) {
                        if (values[n - k] === undefined) { // not given, nor found
                            if (back) stop = { n: n, why: 'before', need: n - k };
                            break;
                        }
                        scope['#' + k] = values[n - k];
                    }
                    y = stop ? NaN : valueAt(tree, n, deg, false, scope);
                }
                if (stop) break;
                if (Math.abs(y) === Infinity) stop = { n: n, why: 'large' };
                else if (isNaN(y) && back) stop = { n: n, why: 'none' };
                else values[n] = y;
                if (!stop && n >= from) list.push(y);
            }
            if (!stop && top < to) stop = { n: top + 1, why: 'many' };
            kept = { key: key, r: { from: from, list: list, stop: stop } };
            return kept.r;
        }

        // the tokens of a part of the text between the terms before: n is the variable, as x is of a function
        function piece(part) {
            var t = part.trim() ? tokens(separators(part, comma), null, true, defs) : [];
            if (!t || t.some(function (q) { return q.t === 'const' && (q.v === 'x' || q.v === 'y'); })) return false;
            t.forEach(function (q) {
                if (q.p && !q.bound && q.v !== 'n' && letters.indexOf(q.v) < 0) letters.push(q.v);
                if (q.of) q.of.letters.forEach(function (k) { if (letters.indexOf(k) < 0) letters.push(k); });
                toks.push(q.p && q.v === 'n' ? { t: 'const', v: 'x' } : q);
            });
            return true;
        }

        // a first term, of numbers and sliders, or with plain an end of n, of numbers alone
        function readOf(part, plain) {
            var t = part.trim() && tokens(separators(part.trim(), comma), null, !plain, plain ? null : defs), tree = t && parse(t);
            if (!tree || !complete(tree) || t.some(function (q) { return q.t === 'const' && (q.v === 'x' || q.v === 'n'); })) return null;
            t.forEach(function (q) { if (q.p && !q.bound && letters.indexOf(q.v) < 0) letters.push(q.v); });
            return tree;
        }
    }

    // A slope field: dy/dx = x – y, or y′ = x – y, its slope at each place a function of x and y,
    // with the places its solutions start in braces after it, {y(0) = 1, y(0) = -2}, as a
    // sequence has its first terms; each of them may be worked out, and be of sliders. Null if
    // the text is not one: dy/dx alone, or an equation after it. kind: 'field'; at(x, y, deg) is
    // the slope there; starts(deg) is [[x0, y0], …] as the sliders are now; text, what is
    // before the braces, and given, the text of each start; letters and angles as of graph
    function slopeField(text, comma, vars, defs) {
        var s = String(text).trim(), head = /^(?:d\s*y\s*\/\s*d\s*x|y\s*['′’])\s*=\s*/.exec(s), m, parts = [], starts = [], letters = [], body, cut, c, f, ok = true;
        if (!head || s.length > MAX_PASTE * 4) return null; // room for its starts; what is before them is held to MAX_PASTE as any equation is
        body = s.slice(head[0].length);
        m = /\{([^{}]*)\}\s*$/.exec(body);
        if (m && apart(m[1], comma).every(function (part) { return /^\s*y\s*\(/.test(part); })) { // the starts; braces of another kind are of the function, its pieces
            parts = apart(m[1], comma);
            body = body.slice(0, m.index).trim();
        }
        if (!body || /[=<>≤≥]/.test(body.replace(/\{[^{}]*\}/g, ''))) return null; // of the pieces of a function in braces, their conditions
        // the inequalities in braces at its end, x - y {0 < x < 3}, of x and y both, kept apart: the
        // slope has no value where one does not hold
        cut = conditions(body, comma, vars, defs);
        if (!cut || !cut.s) return null;
        // of x and y as an equation of them is read, its side less 0; of x alone, or neither, as a function
        c = relation('(' + cut.s + ') = 0', comma, vars, defs);
        if (c && !c.parts) {
            f = c.at;
        } else {
            c = graph(cut.s, comma, vars, defs);
            f = c && function (x, y, deg) { return c.at(x, deg); };
        }
        if (!c) return null;
        if (cut.when.length) {
            f = (function (at) {
                return function (x, y, deg) {
                    return cut.when.every(function (w) { return holds(w, x, y, deg); }) ? at(x, y, deg) : NaN;
                };
            })(f);
        }
        joined([c].concat(cut.when)).forEach(function (k) { if (letters.indexOf(k) < 0) letters.push(k); });
        parts.forEach(function (part) {
            var t = /^\s*y\s*\(([^=]*)\)\s*=(.*)$/.exec(part), a = t && fixed(t[1]), b = t && fixed(t[2]);
            if (!a || !b) ok = false;
            else starts.push([a, b]);
        });
        if (!ok) return null;
        return {
            kind: 'field',
            at: f,
            starts: function (deg) {
                return starts.map(function (q) { return [q[0].at(0, deg), q[1].at(0, deg)]; });
            },
            text: s.slice(0, head[0].length) + body,
            given: parts.map(function (part) { return part.trim(); }),
            angles: c.angles || cut.when.some(function (w) { return w.angles; }) || starts.some(function (q) { return q[0].angles || q[1].angles; }),
            letters: letters
        };

        // a number of a start, which may be worked out and be of sliders, but not of x or y
        function fixed(part) {
            var g = part.trim() && !/\by\b/.test(part) && graph(part, comma, vars, defs);
            if (!g || isNaN(g.at(0, 0)) !== isNaN(g.at(NaN, 0))) return null;
            g.letters.forEach(function (k) { if (letters.indexOf(k) < 0) letters.push(k); });
            return g;
        }
    }

    // A solution of a slope field through (x0, y0), from x0 on to the right as far as to and to
    // the left as far as from: by Runge and Kutta's way of the fourth order, in steps of h, each
    // halved, down to a 1024th of h, until neither its slope, nor how its slope changes across
    // it, moves y more than dy in it; where it is steeper than that, in steps of dy in y, so that
    // it follows a curve that turns up steeply however far out, and stops where it turns back,
    // not jumping across; with dy, where it is drawn onto a curve faster than a step, by Euler's
    // way backward. { pts: [[x, y], …] by x, back and ahead: where
    // it stops each way and why, { x, y, why: 'none' of a slope of no value, 'large' of y past big,
    // 'steep' of one steeper than its smallest step can follow, 'many' of more than 100000 steps;
    // past big only as it goes further out, so one from far out on its way back in is followed },
    // or null where it goes as far as it was to go }. h and dy may be functions of x and of y, the
    // step there, as a pixel on a log scale is
    function solveField(field, x0, y0, from, to, deg, h, dy, big) {
        var hAt = typeof h === 'function' && h, dyAt = typeof dy === 'function' && dy, back = walk(-1, from), ahead = walk(1, to);
        return { pts: back.pts.reverse().concat(isFinite(field.at(x0, y0, deg)) ? [[x0, y0]] : [], ahead.pts), back: back.stop, ahead: ahead.stop };

        // the steps where it is
        function steps(x, y) {
            if (hAt) h = hAt(x);
            if (dyAt) dy = dyAt(y);
        }

        function walk(dir, end) {
            var x = x0, y = y0, pts = [], stop = null, n = 0, last, step, k1, k2, k3, k4, next, ok, j, up, nx, ny;
            steps(x0, y0);
            last = h;
            if (!isFinite(x0) || !isFinite(y0)) return { pts: pts, stop: { x: x0, y: y0, why: 'none' } };
            while ((end - x) * dir > 1e-9 * h && !stop) {
                steps(x, y);
                k1 = field.at(x, y, deg);
                if (!isFinite(k1)) {
                    stop = { x: x, y: y, why: isNaN(k1) ? 'none' : 'steep' };
                    break;
                }
                up = dy && Math.abs(k1) * h > dy;
                if (!up) {
                    across();
                    up = dy && !ok && isFinite(next);
                    if (up) climb();
                } else {
                    climb();
                    if (!ok) { // flat soon after, as –10y onto 0 from far out
                        across();
                        up = !ok && isFinite(next);
                    }
                }
                if (!ok) stop = { x: x, y: y, why: up ? 'steep' : isNaN(next) ? 'none' : !isFinite(next) ? 'large' : 'steep' };
                else if (Math.abs(ny) > (big || 1e12) && Math.abs(ny) >= Math.abs(y)) stop = { x: x, y: y, why: 'large' }; // past big and going further, not on its way back
                else if (++n > 100000) stop = { x: x, y: y, why: 'many' };
                else {
                    last = Math.max(Math.abs(nx - x), h / 1024);
                    x = nx;
                    y = ny;
                    pts.push([x, y]);
                }
            }
            return { pts: pts, stop: stop };

            // a step on in x, of h or less, each halved down to a 1024th of h until its slope, and
            // how its slope changes across it, move y no more than dy: its end nx, ny; ok where taken
            function across() {
                j = dy ? pull(x, y, k1) : 0;
                for (step = dir * Math.min(h, 2 * last, Math.abs(end - x)); ; step /= 2) {
                    if (step * j < -2) {
                        // drawn onto a curve faster than the step, as x – y onto x – 1 from far out: by
                        // Euler's way backward, which settles on it where the fourth order would swing
                        // off it ever wider, or take steps far under a pixel
                        next = settle(x + step, y, step);
                        k4 = field.at(x + step, next, deg);
                        ok = isFinite(next) && isFinite(k4) && Math.abs(next - y - step * k4) <= 1e-6 * dy && Math.abs(step * (k4 - k1)) <= 2 * dy && Math.abs(next - y) <= dy;
                    } else {
                        k2 = field.at(x + step / 2, y + step * k1 / 2, deg);
                        k3 = field.at(x + step / 2, y + step * k2 / 2, deg);
                        k4 = field.at(x + step, y + step * k3, deg);
                        next = y + step * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
                        ok = isFinite(next) && (!dy || (Math.abs(step) * Math.max(Math.abs(k1), Math.abs(k4), Math.abs(k2 - k1), Math.abs(k3 - k1), Math.abs(k4 - k1)) <= dy &&
                            Math.abs(next - y) <= dy));
                    }
                    if (ok || Math.abs(step) <= h / 1024) break;
                }
                nx = x + step;
                ny = next;
            }

            // a step on in y where it is steeper than a step in x can follow, as 2e^–x going left
            // from far out: x moved by how it changes with y, 1 over the slope; each halved, down to
            // a 1024th of dy, until that moves x no more than h and the slope keeps its sign, not
            // past where it turns back, as a circle at its side: its end nx, ny; ok where taken
            function climb() {
                for (step = k1 * dir > 0 ? dy : -dy; ; step /= 2) {
                    k2 = field.at(x + step / k1 / 2, y + step / 2, deg);
                    k3 = field.at(x + step / k2 / 2, y + step / 2, deg);
                    k4 = field.at(x + step / k3, y + step, deg);
                    next = step * (1 / k1 + 2 / k2 + 2 / k3 + 1 / k4) / 6;
                    ok = isFinite(next) && next * dir > 0 && k1 * k2 > 0 && k1 * k3 > 0 && k1 * k4 > 0 &&
                        Math.abs(step) * Math.max(Math.abs(1 / k1), Math.abs(1 / k4), Math.abs(1 / k2 - 1 / k1), Math.abs(1 / k3 - 1 / k1), Math.abs(1 / k4 - 1 / k1)) <= h;
                    if (ok || Math.abs(step) <= dy / 1024) break;
                }
                nx = x + next;
                ny = y + step;
            }
        }

        // how the slope at (x, y) changes with y, k1 the slope there; 0 where it cannot be told
        function pull(x, y, k1) {
            var d = 1e-6 * Math.max(Math.abs(y), dy), j = (field.at(x, y + d, deg) - k1) / d;
            return isFinite(j) ? j : 0;
        }

        // y at x of a step from y over step by Euler's way backward: the y whose slope there takes
        // the step from y to it, found by Newton's way; NaN where a slope on the way has no value
        function settle(x, y, step) {
            var at = y, i, k, g, j;
            for (i = 0; i < 30; i++) {
                k = field.at(x, at, deg);
                g = at - y - step * k;
                j = 1 - step * pull(x, at, k);
                if (!isFinite(g) || !j) return NaN;
                at -= g / j;
                if (Math.abs(g / j) <= 1e-9 * Math.max(Math.abs(at), dy)) break;
            }
            return at;
        }
    }

    // Points to plot, as a list: (1, 2), (2, 4.1), (3, 5.9), or with the comma in use (1,5; 2).
    // [{ x, y }], or null if the text is not one. With vars, of the letters of sliders too, as
    // lettered has them: (a, b), (a, 2), (1, a^2). One point may be named, A = (2, 4), P1 = (a, b):
    // the list has its name, and where its x and y are counted from the start of the text
    function points(text, comma, vars, defs) {
        var named = /^\s*([A-Z]\d*'*)\s*=\s*(?=\()/.exec(text), s = String(text).trim().replace(/[−–]/g, '-'), out = [], rest,
            num = '\\s*([-+]?(?:\\d+' + (comma ? ',' : '\\.') + '?\\d*|' + (comma ? ',' : '\\.') + '\\d+)(?:[eE][-+]?\\d+)?)\\s*',
            pair = new RegExp('\\(' + num + (comma ? ';' : '[,;]') + num + '\\)', 'g');
        if (named) {
            out = points(String(text).slice(named[0].length), comma, vars, defs);
            if (!out || out.length !== 1) return null;
            out.name = named[1];
            (out[0].at || []).forEach(function (span) {
                span[0] += named[0].length;
                span[1] += named[0].length;
            });
            return out;
        }
        if (s.length > MAX_PASTE * 20) return null;
        if (/["“”]/.test(s)) { // the text of a point after it, (2, 4) "Peak": its label
            rest = [];
            s = String(text).replace(/"([^"]*)"|“([^”]*)”/g, function (all, a, b, at) {
                rest.push({ at: at, text: (a === undefined ? b : a).trim() });
                return all.replace(/[\s\S]/g, ' '); // as long as it was, so the points are where they were
            });
            out = vars && !/["“”]/.test(s) ? points(s, comma, vars, defs) || (s.indexOf('[') < 0 && lettered(s, comma, vars, defs)) : null;
            if (out && !out.update) out = lettered(s, comma, vars, defs); // of numbers too, each where it is in the text, so a drag leaves the rest of it
            if (!out) return null;
            rest.forEach(function (l) {
                var of = out.filter(function (q) { return q.fixed || q.at[0][0] < l.at; });
                if (!of.length) out.none = true;
                else if (of[0].fixed) of.forEach(function (q) { q.label = l.text; });
                else of[of.length - 1].label = l.text;
            });
            return out.none ? null : out;
        }
        if (s.indexOf('[') > -1) return vars ? listedPoints(String(text), comma, vars, defs) : null;
        rest = s.replace(pair, function (all, x, y) {
            out.push({ x: +x.replace(',', '.'), y: +y.replace(',', '.') });
            return ' ';
        });
        return out.length && /^[\s,;]*$/.test(rest) ? out : vars ? lettered(String(text), comma, vars, defs) : null;
    }

    // A shape of points: polygon((0, 0), (3, 0), (0, 4)), segment((0, 0), (1, 2)), vector((0, 0), (3, 2)); or a drawing of a
    // list of numbers: histogram([1, 2, 2, 4]), its bars 1 wide or as wide as a number after the list, dotplot([1, 2, 2])
    // and boxplot([1, 2, 5]), its box about y = 1. A list as points gives, of letters too, with shape, its kind, and
    // paths, the lines to draw: each its places [x, y], closed and filled or not, and arrow, of a vector. The points of
    // a drawing are fixed, not to drag: the tops of its bars, or its five numbers. Null if the text is not one
    function shape(text, comma, vars, defs) {
        var m = /^(\s*(polygon|segment|vector)\s*\()([\s\S]*)\)\s*$/i.exec(text), out, update, list, width, kind;
        function line(places, closed) {
            return { places: places, closed: !!closed };
        }
        if (m) {
            out = lettered(m[3], comma, vars, defs);
            kind = m[2].toLowerCase();
            if (!out || (kind === 'polygon' ? out.length < 3 : out.length !== 2)) return null;
            out.forEach(function (q) {
                q.at.forEach(function (span) {
                    span[0] += m[1].length;
                    span[1] += m[1].length;
                });
            });
            update = out.update;
            out.update = function (deg) {
                update(deg);
                out.paths = [line(out.map(function (q) { return [q.x, q.y]; }), kind === 'polygon')];
                out.paths[0].arrow = kind === 'vector';
                return out;
            };
        } else {
            m = /^\s*(histogram|dotplot|boxplot)\s*\(\s*(\[[^\[\]]*\])\s*(?:[,;]([^\[\]]+))?\)\s*$/i.exec(text);
            list = m && members(m[2], comma, MAX_NUMBERS);
            kind = m && m[1].toLowerCase();
            if (!list || !list.length || (m[3] && kind !== 'histogram')) return null;
            list = list.map(function (t) { return constant(t, comma, vars, defs); });
            width = constant(m[3] || '1', comma, vars, defs);
            if (!width || !list.every(Boolean)) return null;
            out = [];
            out.letters = joined(list.concat(width));
            out.update = function (deg) {
                var at = list.map(function (c) { return c.at(0, deg); }).filter(isFinite), w = width.at(0, deg), counts = {}, s;
                function add(x, y) {
                    out.push({ x: x, y: y, fixed: true });
                }
                out.length = 0;
                out.paths = [];
                if (!at.length || !(w > 0)) return out;
                if (kind === 'boxplot') {
                    s = stats(at);
                    [s.min, s.q1, s.median, s.q3, s.max].forEach(function (x) { if (isFinite(x)) add(x, 1); });
                    if (!isFinite(s.q1)) return out;
                    out.paths = [line([[s.q1, 0.5], [s.q3, 0.5], [s.q3, 1.5], [s.q1, 1.5]], true), line([[s.median, 0.5], [s.median, 1.5]]),
                        line([[s.min, 1], [s.q1, 1]]), line([[s.q3, 1], [s.max, 1]]), line([[s.min, 0.75], [s.min, 1.25]]), line([[s.max, 0.75], [s.max, 1.25]])];
                    return out;
                }
                at.sort(function (a, b) { return a - b; }).forEach(function (x) {
                    var k = kind === 'histogram' ? Math.floor(tidy(x / w) + 1e-12) : x;
                    counts[k] = (counts[k] || 0) + 1;
                    if (kind === 'dotplot') add(x, counts[k]);
                });
                if (kind === 'histogram') {
                    Object.keys(counts).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
                        var a = tidy(k * w), b = tidy((k + 1) * w);
                        add(tidy((a + b) / 2), counts[k]);
                        out.paths.push(line([[a, 0], [a, counts[k]], [b, counts[k]], [b, 0]], true));
                    });
                }
                return out;
            };
        }
        out.shape = kind;
        return out.update(0);
    }

    // Points of lists, ([1, 2, 3], [4, 5, 6]) as (1, 4), (2, 5), (3, 6), and ([1...5], [1...5]^2): as lettered has them, not to
    // drag, as a number of a list is not in the text once for each. Null if one is not a point
    function listedPoints(text, comma, vars, defs) {
        var each = members(text, comma), lists = (each || []).map(function (t) { return lettered(t, comma, vars, defs); }), out = [], of = [], depth = 0;
        if (!lists.length || !lists.every(Boolean)) return null;
        text.replace(/[()[]/g, function (c) { // which of the points are of a list: (1, 2) beside one is there once
            if (c === '(' && !depth++) of.push(false);
            if (c === ')') depth--;
            if (c === '[') of[of.length - 1] = true;
            return c;
        });
        lists.forEach(function (list, k) {
            list.forEach(function (q, j) {
                if (k && !of[j]) return;
                q.fixed = true;
                out.push(q);
            });
        });
        out.letters = joined(lists);
        out.update = function (deg) {
            lists.forEach(function (list) { list.update(deg); });
            return out;
        };
        return out;
    }

    // Points of which an x or a y is worked out, of the letters of sliders as vars has them:
    // (a, b), (a, 2), (cos a, sin a); null if one is not, or has x. Each has where its x and its y are
    // in the text, at: [[from, to], [from, to]], and as a drag moves them, letter: of each, the letter
    // it is alone, '' for a number, else null, as it cannot be moved. The list has its letters, and
    // update(deg), which works out each x and y again as the sliders are now
    function lettered(text, comma, vars, defs) {
        var s = text.replace(/[−–]/g, '-'), out = [], letters = [], mark = comma ? /;/ : /[,;]/, k = 0, from, depth, parts, p,
            num = new RegExp('^[-+]?(?:\\d+' + (comma ? ',' : '\\.') + '?\\d*|' + (comma ? ',' : '\\.') + '\\d+)(?:[eE][-+]?\\d+)?$');
        if (s.length > MAX_PASTE) return null;
        while (k < s.length) {
            if (/[\s,;]/.test(s.charAt(k))) { // between the points
                k++;
                continue;
            }
            if (s.charAt(k) !== '(') return null;
            parts = [];
            for (from = k + 1, depth = 0; k < s.length; k++) { // its two parts, at its mark, not in brackets of their own
                if (s.charAt(k) === '(') depth++;
                else if (s.charAt(k) === ')' && !--depth) break;
                else if (depth === 1 && mark.test(s.charAt(k))) {
                    parts.push([from, k]);
                    from = k + 1;
                }
            }
            if (k++ >= s.length || parts.push([from, k - 1]) !== 2) return null;
            p = { x: NaN, y: NaN, at: [], letter: [], trees: [] };
            if (!parts.every(function (span, j) {
                var part = s.slice(span[0], span[1]), bare = part.trim(), toks = bare && tokens(separators(bare, comma), null, true, defs), tree;
                if (!toks || toks.some(function (t) { return t.t === 'const' && t.v === 'x' && !t.p; })) return false;
                tree = parse(toks);
                if (!tree || !complete(tree)) return false;
                toks.forEach(function (t) {
                    if (t.p && !t.bound && letters.indexOf(t.v) < 0) letters.push(t.v);
                    if (t.of) t.of.letters.forEach(function (n) { if (letters.indexOf(n) < 0) letters.push(n); });
                });
                p.at[j] = [span[0] + part.indexOf(bare), span[0] + part.indexOf(bare) + bare.length];
                p.letter[j] = num.test(bare) ? '' : toks.length === 1 && toks[0].p && !toks[0].bound ? toks[0].v : null;
                p.trees[j] = tree;
                return true;
            })) return null;
            out.push(p);
        }
        if (!out.length) return null;
        out.letters = letters;
        out.update = function (deg) {
            out.forEach(function (q) {
                q.x = valueAt(q.trees[0], 0, deg, false, vars);
                q.y = valueAt(q.trees[1], 0, deg, false, vars);
            });
            return out;
        };
        return out.update(0);
    }

    // The straight line nearest points, by least squares: y = m x + b, and r², how much of how
    // the y differ it tells, 1 for points on it. Null for fewer than two x. raw: m and b not rounded
    function fitLine(points, raw) {
        var n = points.length, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, m, b, top, all;
        points.forEach(function (p) {
            sx += p.x;
            sy += p.y;
        });
        sx /= n;
        sy /= n;
        points.forEach(function (p) {
            sxx += (p.x - sx) * (p.x - sx);
            sxy += (p.x - sx) * (p.y - sy);
            syy += (p.y - sy) * (p.y - sy);
        });
        if (n < 2 || !(sxx > 0)) return null;
        m = sxy / sxx;
        b = sy - m * sx;
        top = syy - m * sxy; // what is left off the line
        all = syy;
        return {
            m: raw ? m : +m.toPrecision(10),
            b: raw ? b : Math.abs(b) <= 1e-12 * Math.max(Math.abs(sy), 1) ? 0 : +b.toPrecision(10),
            r2: all > 0 ? +Math.max(0, Math.min(1, 1 - top / all)).toPrecision(10) : 1
        };
    }

    // A model of one's own nearest points, by least squares: model a function of x of letters, as graph
    // gives, y ~ a x^2 + b, its letters those to find, keys, which vars holds the values of, as they are
    // set to the best. Levenberg–Marquardt, from the values the letters have, and from 1, 0.5, -1 and 0.1
    // for each, the nearest of them kept: a line or a polynomial in one step, a·e^(k x) in a few.
    // { values: { a, b }, r2 }, its values set in vars; null where there are more letters than points or
    // none comes near, vars as they were
    function fitModel(points, model, keys, vars, deg) {
        var n = points.length, m = keys.length, was = keys.map(function (k) { return vars[k]; }), best = null, my = 0, all = 0;
        if (!m || n < m) return null;
        // how far the model is from the points, as the sum of the squares of the misses, of these values
        function misses(p) {
            keys.forEach(function (k, j) { vars[k] = p[j]; });
            return points.map(function (q) { return q.y - model.at(q.x, deg); });
        }
        function cost(r) {
            var c = r.reduce(function (s, e) { return s + e * e; }, 0);
            return isFinite(c) ? c : Infinity;
        }
        // the change of the values that solves (JᵀJ + λ diag JᵀJ) d = Jᵀr, by elimination; null if none
        function step(J, r, lambda) {
            var A = [], i, j, k, t, f;
            for (i = 0; i < m; i++) {
                A.push([]);
                for (j = 0; j < m; j++) A[i].push(J.reduce(function (s, row) { return s + row[i] * row[j]; }, 0));
                A[i][i] *= 1 + lambda;
                if (!A[i][i]) A[i][i] = lambda;
                A[i].push(J.reduce(function (s, row, q) { return s + row[i] * r[q]; }, 0));
            }
            for (k = 0; k < m; k++) {
                for (t = k, i = k + 1; i < m; i++) if (Math.abs(A[i][k]) > Math.abs(A[t][k])) t = i;
                f = A[k];
                A[k] = A[t];
                A[t] = f;
                if (!A[k][k] || !isFinite(A[k][k])) return null;
                for (i = k + 1; i < m; i++) {
                    f = A[i][k] / A[k][k];
                    for (j = k; j <= m; j++) A[i][j] -= f * A[k][j];
                }
            }
            for (k = m - 1; k >= 0; k--) {
                for (j = k + 1; j < m; j++) A[k][m] -= A[k][j] * A[j][m];
                A[k][m] /= A[k][k];
            }
            return A.map(function (row) { return row[m]; });
        }
        function solve(p) {
            var r = misses(p), c = cost(r), lambda = 1e-3, it, J, d, q, rq, cq;
            for (it = 0; it < 200 && isFinite(c) && lambda < 1e12; it++) {
                J = points.map(function () { return []; });
                p.forEach(function (v, j) { // the slope of each value, from a nudge of it
                    var h = 1e-6 * Math.max(1, Math.abs(v)), up = p.slice();
                    up[j] += h;
                    misses(up).forEach(function (e, i) { J[i][j] = (r[i] - e) / h; });
                });
                if (J.some(function (row) { return row.some(function (v) { return !isFinite(v); }); })) return null;
                for (;;) {
                    d = step(J, r, lambda);
                    q = d && p.map(function (v, j) { return v + d[j]; });
                    rq = q && misses(q);
                    cq = rq ? cost(rq) : Infinity;
                    if (cq < c) break;
                    lambda *= 10;
                    if (lambda >= 1e12) return { p: p, c: c };
                }
                lambda = Math.max(lambda / 10, 1e-12);
                if (c - cq <= 1e-15 * c + 1e-300) return { p: q, c: cq };
                p = q;
                r = rq;
                c = cq;
            }
            return isFinite(c) ? { p: p, c: c } : null;
        }
        [was.map(function (v) { return isFinite(v) ? v : 1; }), 1, 0.5, -1, 0.1].forEach(function (start) {
            var got = solve(Array.isArray(start) ? start : keys.map(function () { return start; }));
            if (got && (!best || got.c < best.c)) best = got;
        });
        if (!best) {
            keys.forEach(function (k, j) { vars[k] = was[j]; });
            return null;
        }
        points.forEach(function (q) { my += q.y / n; });
        points.forEach(function (q) { all += (q.y - my) * (q.y - my); });
        misses(best.p.map(function (v) { return +v.toPrecision(12); }));
        return {
            values: keys.reduce(function (o, k) {
                o[k] = vars[k];
                return o;
            }, {}),
            r2: all > 0 ? +Math.max(0, 1 - best.c / all).toPrecision(10) : 1
        };
    }

    // The curve of a kind nearest points, by least squares: lin, y = m x + b; quad, y = a x² + b x + c;
    // exp, y = a·bˣ; pow, y = a·xᵇ; log, y = a + b ln x. The last three are the straight line of
    // ln y or ln x, as calculators fit them, with that line's r². { kind, k: its numbers in that
    // order, r2, at(x) }. Null where the points cannot have one: too few x, or a y or an x not
    // above 0 where its logarithm is taken
    // Of the statistics as well: cubic, y = a x³ + b x² + c x + d; and logistic, y = c / (1 + a e^(–b x)), as a TI-84 has it
    function fit(points, kind) {
        var line, k, logX = kind === 'pow' || kind === 'log', logY = kind === 'exp' || kind === 'pow', at;
        if (kind === 'quad') return fitQuad(points);
        if (kind === 'cubic') return fitPoly(points, 3);
        if (kind === 'logistic') return fitLogistic(points);
        if (points.some(function (p) { return (logX && !(p.x > 0)) || (logY && !(p.y > 0)); })) return null;
        if (kind === 'lin') line = fitLine(points);
        else line = fitLine(points.map(function (p) { return { x: logX ? Math.log(p.x) : p.x, y: logY ? Math.log(p.y) : p.y }; }), true);
        if (!line) return null;
        k = kind === 'exp' ? [Math.exp(line.b), Math.exp(line.m)] : kind === 'pow' ? [Math.exp(line.b), line.m] :
            kind === 'log' ? [line.b, line.m] : [line.m, line.b];
        k = k.map(function (n) { return +n.toPrecision(10); });
        at = {
            lin: function (x) { return k[0] * x + k[1]; },
            exp: function (x) { return k[0] * Math.pow(k[1], x); },
            pow: function (x) { return k[0] * Math.pow(x, k[1]); },
            log: function (x) { return k[0] + k[1] * Math.log(x); }
        }[kind];
        return at ? { kind: kind, k: k, r2: line.r2, at: at } : null;
    }

    // y = a x² + b x + c nearest points: the sums of x from their middle, so they stay small,
    // solved by elimination; a number as small as the values' rounding is 0. Null for fewer than three x
    function fitQuad(points) {
        var n = points.length, mx = 0, my = 0, s = [0, 0, 0, 0, 0], t = [0, 0, 0], big = 0, top = 0, all = 0, xs = [], m, q, k;
        points.forEach(function (p) {
            mx += p.x / n;
            my += p.y / n;
            if (xs.indexOf(p.x) < 0) xs.push(p.x);
        });
        if (xs.length < 3) return null;
        points.forEach(function (p) {
            var u = p.x - mx;
            for (k = 0; k <= 4; k++) s[k] += Math.pow(u, k);
            for (k = 0; k <= 2; k++) t[k] += Math.pow(u, k) * p.y;
            big = Math.max(big, Math.abs(p.y));
        });
        m = solve([[s[4], s[3], s[2]], [s[3], s[2], s[1]], [s[2], s[1], s[0]]], [t[2], t[1], t[0]]);
        if (!m) return null;
        q = [m[0], m[1] - 2 * m[0] * mx, m[0] * mx * mx - m[1] * mx + m[2]]; // in x, not x less its middle
        xs = Math.max.apply(null, xs.map(Math.abs));
        q = q.map(function (c, k) { return Math.abs(c) * Math.pow(Math.max(xs, 1), 2 - k) <= 1e-12 * Math.max(big, 1e-300) ? 0 : +c.toPrecision(10); });
        points.forEach(function (p) {
            top += Math.pow(p.y - ((q[0] * p.x + q[1]) * p.x + q[2]), 2);
            all += (p.y - my) * (p.y - my);
        });
        return {
            kind: 'quad',
            k: q,
            r2: all > 0 ? +Math.max(0, Math.min(1, 1 - top / all)).toPrecision(10) : 1,
            at: function (x) { return (q[0] * x + q[1]) * x + q[2]; }
        };
    }

    // r² of a curve through points: how much of how the y differ it tells, 1 for points all on it
    function rSquared(points, at) {
        var n = points.length, my = 0, top = 0, all = 0;
        points.forEach(function (p) { my += p.y / n; });
        points.forEach(function (p) {
            top += Math.pow(p.y - at(p.x), 2);
            all += (p.y - my) * (p.y - my);
        });
        return all > 0 ? +Math.max(0, Math.min(1, 1 - top / all)).toPrecision(10) : 1;
    }

    // A polynomial of the power d nearest points, its numbers from the highest power down: worked out in u, x from its
    // middle over its spread, so the sums stay near 1, then written in x again. Null for fewer than d + 1 x
    function fitPoly(points, d) {
        var n = points.length, mx = 0, h = 0, xs = [], s = [], t = [], a, c, q = [], j, k, at;
        points.forEach(function (p) {
            mx += p.x / n;
            if (xs.indexOf(p.x) < 0) xs.push(p.x);
        });
        if (xs.length < d + 1) return null;
        points.forEach(function (p) { h = Math.max(h, Math.abs(p.x - mx)); });
        for (k = 0; k <= 2 * d; k++) s[k] = 0;
        for (k = 0; k <= d; k++) t[k] = 0;
        points.forEach(function (p) {
            var u = (p.x - mx) / h;
            for (k = 0; k <= 2 * d; k++) s[k] += Math.pow(u, k);
            for (k = 0; k <= d; k++) t[k] += Math.pow(u, k) * p.y;
        });
        a = [];
        for (j = 0; j <= d; j++) {
            a.push([]);
            for (k = 0; k <= d; k++) a[j].push(s[j + k]);
        }
        c = solve(a, t); // c[k], of u^k
        if (!c) return null;
        // u^k = ((x – mx)/h)^k: the part of x^j of each, by the binomial
        for (j = 0; j <= d; j++) {
            q[j] = 0;
            for (k = j; k <= d; k++) q[j] += c[k] * choose(k, j) * Math.pow(-mx, k - j) / Math.pow(h, k);
        }
        q = q.reverse().map(function (v) { return +v.toPrecision(10) + 0; }); // from the highest power
        at = function (x) { return q.reduce(function (y, v) { return y * x + v; }, 0); };
        return { kind: d === 3 ? 'cubic' : 'poly' + d, k: q, r2: rSquared(points, at), at: at };
        function choose(m, r) {
            var v = 1, i;
            for (i = 1; i <= r; i++) v = v * (m - r + i) / i;
            return v;
        }
    }

    // y = c / (1 + a e^(–b x)) nearest points, by Levenberg and Marquardt's way from the straight line of ln(c/y – 1), c a little
    // above the highest y; a and c kept above 0 as their logarithms, x from its middle. Every y above 0, and four x or more
    function fitLogistic(points) {
        var n = points.length, mx = 0, top = -Infinity, xs = [], p, sse, lambda = 1e-3, i, line, best;
        points.forEach(function (q) {
            mx += q.x / n;
            top = Math.max(top, q.y);
            if (xs.indexOf(q.x) < 0) xs.push(q.x);
        });
        if (xs.length < 4 || points.some(function (q) { return !(q.y > 0); })) return null;
        line = fitLine(points.map(function (q) { return { x: q.x - mx, y: Math.log(top * 1.1 / q.y - 1) }; }), true);
        if (!line) return null;
        p = [line.b, -line.m, Math.log(top * 1.1)]; // ln a about the middle, b, ln c
        function errors(p) {
            return points.map(function (q) { return q.y - Math.exp(p[2]) / (1 + Math.exp(p[0] - p[1] * (q.x - mx))); });
        }
        function sum(e) {
            return e.reduce(function (s, v) { return s + v * v; }, 0);
        }
        sse = sum(errors(p));
        for (i = 0; i < 300 && lambda < 1e12; i++) {
            var jt = [[], [], []], e = errors(p), g = [0, 0, 0], m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], step, next, s2, r, c;
            points.forEach(function (q, at) {
                var x = q.x - mx, ex = Math.exp(p[0] - p[1] * x), dd = 1 + ex, f = Math.exp(p[2]) / dd;
                jt[0][at] = -f * ex / dd; // ∂f/∂ ln a
                jt[1][at] = f * ex * x / dd; // ∂f/∂b
                jt[2][at] = f; // ∂f/∂ ln c
            });
            for (r = 0; r < 3; r++) {
                for (c = 0; c < 3; c++) m[r][c] = jt[r].reduce(function (s, v, at) { return s + v * jt[c][at]; }, 0);
                g[r] = jt[r].reduce(function (s, v, at) { return s + v * e[at]; }, 0);
            }
            step = solve(m.map(function (row, r) { return row.map(function (v, c) { return r === c ? v * (1 + lambda) : v; }); }), g);
            if (!step) { lambda *= 10; continue; }
            next = p.map(function (v, r) { return v + step[r]; });
            s2 = sum(errors(next));
            if (s2 < sse) {
                if (sse - s2 <= 1e-15 * sse) { p = next; sse = s2; break; }
                p = next;
                sse = s2;
                lambda /= 10;
            } else {
                lambda *= 10;
            }
        }
        best = [Math.exp(p[0] + p[1] * mx), p[1], Math.exp(p[2])].map(function (v) { return +v.toPrecision(10); });
        if (!best.every(isFinite) || !(best[0] > 0)) return null;
        var at = function (x) { return best[2] / (1 + best[0] * Math.exp(-best[1] * x)); };
        return { kind: 'logistic', k: best, r2: rSquared(points, at), at: at };
    }

    // a times x is b, for a square a, by elimination with the largest first; null if it has no one answer
    function solve(a, b) {
        var n = b.length, i, j, k, p, f, x = [];
        a = a.map(function (row, i) { return row.concat([b[i]]); });
        for (i = 0; i < n; i++) {
            p = i;
            for (j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j;
            if (!(Math.abs(a[p][i]) > 1e-300)) return null;
            f = a[i];
            a[i] = a[p];
            a[p] = f;
            for (j = i + 1; j < n; j++) {
                f = a[j][i] / a[i][i];
                for (k = i; k <= n; k++) a[j][k] -= f * a[i][k];
            }
        }
        for (i = n - 1; i >= 0; i--) {
            f = a[i][n];
            for (k = i + 1; k < n; k++) f -= a[i][k] * x[k];
            x[i] = f / a[i][i];
        }
        return x.every(isFinite) ? x : null;
    }

    // ---------- the points of a graph worth marking ---------- //

    // Where the lines of two equations cross within the view, a and b their differences: in each
    // square of a grid where both change sign, Newton's steps for both at once from its middle,
    // kept if they end close by. Each is { x, y }, once. With view.logx its columns evenly apart
    // in x's power of ten, as the plot has them
    function crossings(a, b, view, deg) {
        var n = 80, dy = (view.y1 - view.y0) / n, fa = [], fb = [], out = [], i, j, at = sampleX(view, n), dx;
        function f(x, y) {
            return [a.at(x, y, deg), b.at(x, y, deg)];
        }
        function changes(g, i, j) {
            var k = [g[j][i], g[j][i + 1], g[j + 1][i], g[j + 1][i + 1]];
            return k.every(isFinite) && Math.min.apply(null, k) <= 0 && Math.max.apply(null, k) >= 0;
        }
        for (j = 0; j <= n; j++) {
            fa.push([]);
            fb.push([]);
            for (i = 0; i <= n; i++) {
                fa[j].push(a.at(at.xs[i], view.y0 + j * dy, deg));
                fb[j].push(b.at(at.xs[i], view.y0 + j * dy, deg));
            }
        }
        for (j = 0; j < n; j++) {
            for (i = 0; i < n; i++) {
                if (changes(fa, i, j) && changes(fb, i, j)) {
                    dx = at.step(at.xs[i]);
                    newton(at.log ? Math.sqrt(at.xs[i] * at.xs[i + 1]) : view.x0 + (i + 0.5) * dx, view.y0 + (j + 0.5) * dy);
                }
            }
        }
        return out;

        function newton(x, y) {
            var x0 = x, y0 = y, hx = dx * 1e-5, hy = dy * 1e-5, k, v, ax, ay, bx, by, d, sx, sy;
            for (k = 0; k < 40; k++) {
                v = f(x, y);
                ax = (a.at(x + hx, y, deg) - a.at(x - hx, y, deg)) / (2 * hx);
                ay = (a.at(x, y + hy, deg) - a.at(x, y - hy, deg)) / (2 * hy);
                bx = (b.at(x + hx, y, deg) - b.at(x - hx, y, deg)) / (2 * hx);
                by = (b.at(x, y + hy, deg) - b.at(x, y - hy, deg)) / (2 * hy);
                d = ax * by - ay * bx;
                if (!isFinite(d) || !d || !isFinite(v[0]) || !isFinite(v[1])) return;
                sx = (v[0] * by - v[1] * ay) / d;
                sy = (v[1] * ax - v[0] * bx) / d;
                x -= sx;
                y -= sy;
                if (Math.abs(sx) <= dx * 1e-13 && Math.abs(sy) <= dy * 1e-13) break;
            }
            if (Math.abs(x - x0) > 1.5 * dx || Math.abs(y - y0) > 1.5 * dy) return; // gone to another
            v = f(x, y);
            if (!(Math.abs(v[0]) <= 1e-7 * (1 + Math.abs(a.at(x + dx, y, deg))) && Math.abs(v[1]) <= 1e-7 * (1 + Math.abs(b.at(x + dx, y, deg))))) return;
            x = +x.toPrecision(12);
            y = +y.toPrecision(12);
            if (out.some(function (p) { return Math.abs(p.x - x) < at.step(x) / 2 && Math.abs(p.y - y) < dy / 2; })) return;
            out.push({ x: x, y: y });
        }
    }

    // where f crosses 0 between a and b, f(a) being fa: halved until a and b are
    // neighbouring numbers. Null where f has no value on the way, as 1/x at 0
    function bisect(f, a, b, fa) {
        var m, fm, i;
        for (i = 0; i < 200; i++) {
            m = (a + b) / 2;
            if (m <= a || m >= b) break;
            fm = f(m);
            if (!isFinite(fm)) return null;
            if (fm === 0) return m;
            if ((fm < 0) === (fa < 0)) {
                a = m;
                fa = fm;
            } else {
                b = m;
            }
        }
        return Math.abs(f(a)) <= Math.abs(f(b)) ? a : b;
    }

    // where g is highest between a and b, by the golden section
    function peak(g, a, b) {
        var r = (Math.sqrt(5) - 1) / 2, c = b - r * (b - a), d = a + r * (b - a), gc = g(c), gd = g(d), i;
        for (i = 0; i < 120 && c < d; i++) {
            if (gc >= gd) {
                b = d;
                d = c;
                gd = gc;
                c = b - r * (b - a);
                gc = g(c);
            } else {
                a = c;
                c = d;
                gc = gd;
                d = a + r * (b - a);
                gd = g(d);
            }
        }
        return (a + b) / 2;
    }

    // From where to where a top is level to the last digits, as (x – 1)^4 + 1 is near 1, so its middle is the top and
    // not the place the search ended; null where that is no wider than snap reaches, or is wider than s, a line and no top
    function level(g, top, best, s) {
        var least = best - 1e-15 * Math.max(1, Math.abs(best)), ends = [-1, 1].map(function (way) {
            var on = 0, off = s, mid, k;
            if (g(top + way * s) >= least) return NaN;
            for (k = 0; k < 50; k++) {
                mid = (on + off) / 2;
                if (g(top + way * mid) >= least) on = mid; else off = mid;
            }
            return top + way * on;
        });
        return ends[1] - ends[0] > s * 2e-4 ? ends : null;
    }

    // x found to within tol, written as short as it can be while it is as good:
    // 2, not 1.9999999999999998; 90, not 89.99999997
    function snap(x, tol, good) {
        var q, r;
        for (q = Math.pow(10, Math.ceil(Math.log10(tol)) + 1); q >= tol * 1e-7; q /= 10) {
            r = +(Math.round(x / q) * q).toPrecision(15);
            if (Math.abs(r - x) <= tol && good(r)) return r;
        }
        return x;
    }

    // where h is 0, from its samples s at xs: a sample of 0 between others, or a change
    // of sign that halving finds a 0 in. Where h only jumps from one sign to the other,
    // as tan x does at 90°, the halving ends where it is larger, not smaller: no 0 there.
    // None when there are more than KEY_MAX places to look. tol: how near, or what gives it at a place
    function zeros(h, xs, s, tol) {
        var out = [], last = s.length - 1, at = [], k, r, hr;
        for (k = 0; k <= last && at.length <= KEY_MAX; k++) {
            if (s[k] === 0 ? (!k || s[k - 1] !== 0) && (k === last || s[k + 1] !== 0) : k && s[k - 1] * s[k] < 0) at.push(k);
        }
        if (at.length > KEY_MAX) return out;
        at.forEach(function (k) {
            if (s[k] === 0) return out.push(xs[k]); // not on a line of 0s, as y = 0 is
            r = bisect(h, xs[k - 1], xs[k], s[k - 1]);
            hr = r === null ? NaN : Math.abs(h(r));
            if (hr <= Math.min(Math.abs(s[k - 1]), Math.abs(s[k]))) {
                out.push(snap(r, typeof tol === 'function' ? tol(r) : tol, function (q) { return Math.abs(h(q)) <= hr; }));
            }
        });
        return out;
    }

    // n + 1 places across the view from x0 to x1, evenly apart, or with view.logx evenly apart in x's
    // power of ten, as a log axis has them, so its small end is looked at as closely as its large:
    // xs, and step, how far apart they are about x. The ratio of the ends from their powers of ten:
    // from 10^-243 to 10^240, as far out as a log axis goes, x1 / x0 itself is past what numbers reach
    function sampleX(view, n) {
        var log = view.logx && view.x0 > 0 && view.x1 < Infinity, dx = (view.x1 - view.x0) / n,
            r = log && Math.pow(10, (Math.log10(view.x1) - Math.log10(view.x0)) / n), xs = [], k;
        for (k = 0; k <= n; k++) xs.push(log ? view.x0 * Math.pow(r, k) : view.x0 + k * dx);
        if (log) xs[n] = view.x1;
        return { xs: xs, log: log, step: log ? function (x) { return Math.abs(x) * (r - 1); } : function () { return dx; } };
    }

    // The points of the curves worth marking within the view x0 to x1, y0 to y1: where each
    // is 0 (root), its lowest and highest points (min, max), where it bends the other way (infl), where it meets the y axis (yint),
    // and where two of them cross (cross). Each is { t: what it is, one or more of those,
    // x, y, i: the curve, j: the other curve of a crossing }. curves: what graph gives, or
    // null; deg: the unit of angles. A kind with more than KEY_MAX points is left out.
    // rels: the equations of x and y that relation gives, by their boxes, or null: where they
    // meet the x axis (xint) and the y axis (yint), where they cross a curve or each other
    // (cross), each of two inequalities where the other holds, with k the one. planes: the
    // curves of a parameter that plane gives: where they meet the axes and cross a curve or an
    // equation, u being the parameter there. view.logx: x on a log scale, looked at evenly along it.
    // view.until: as trace has it, the list then rough where the time ran out
    function keyPoints(curves, view, deg, rels, planes) {
        var n = 400, at = sampleX(view, n), xs = at.xs, step = at.step, jump = (view.y1 - view.y0) / 2, ys = [], found = [], k, out,
            start = Date.now(), stop = Math.min(start + TRACE_TIME, view.until || Infinity); // past it no more are looked for, as of a sum of thousands of terms

        function tol(x) {
            return step(x) * 1e-6;
        }

        curves.forEach(function (c, i) {
            ys[i] = c && xs.map(function (x) { return c.at(x, deg); });
        });

        function add(list, make) {
            list.forEach(function (x) { found.push(make(x)); });
        }

        curves.forEach(function (c, i) {
            var y = ys[i], highs = [], lows = [], drops = [], a, b, d, pc = c && c.piece && xs.map(function (x) { return c.piece(x, deg); });
            if (!c) return;
            if (pc) y = y.map(function (v, k) { return k && pc[k] !== pc[k - 1] ? NaN : v; }); // no top or bend across where its pieces meet

            function f(x) {
                return c.at(x, deg);
            }
            // true if the curve may jump between a and b and stays within bounds, as its reach tells: the
            // step of floor x, ceil x or x mod 3, where a sample on each side looks like a top or a bend.
            // Not where it may have no end, as sin(x)/x by 0, which only its reach cannot tell
            function jumps(a, b) {
                var r = c.reach && c.reach(a, b, deg);
                return !!r && !r[2] && isFinite(r[0]) && isFinite(r[1]);
            }
            function jumpsAt(k0, k1) {
                return jumps(xs[Math.max(0, k0)], xs[Math.min(n, k1)]);
            }
            // true if the curve goes smoothly at x, as far as the samples tell: a billionth of a step on it
            // changes it no more than a tenth of what a step does, as even the sharp point of |x|^0.1 at 0
            // does. Not where a step holds more turns than the samples tell apart, as sin x has far out on
            // a log scale, a step there of 10^60: the samples are as if at random, and a root, a top or a
            // bend found between them is none, or one of thousands as like it
            function smooth(x) {
                var s = step(x), y0 = f(x), near = Math.abs(f(x + s * 1e-9) - y0);
                return !(near > 0.1 * (Math.abs(f(x + s) - y0) + Math.abs(f(x - s) - y0)) + 1e-12 * Math.abs(y0));
            }
            // true if f is on one side of v, or each way the other, ever closer to x: a thousandth, a millionth and a
            // billionth of a step either side, as a sharp point is however steep, x^(1/21) through 0 or |x|^0.05 at its
            // bottom, and samples as if at random are not. way: 1 the same side both ways, as of a top, -1 the other
            function sided(x, v, way) {
                var s = step(x);
                return [1e-3, 1e-6, 1e-9].every(function (e) {
                    var l = f(x - s * e) - v, r = f(x + s * e) - v;
                    return way > 0 ? l * r > 0 && (l > 0) === (f(x - s * 1e-3) - v > 0) : l * r < 0 && (r > 0) === (f(x + s * 1e-3) - v > 0);
                });
            }
            // a root found, near 0 beside what a step either side is, where the curve goes smoothly, through 0 however
            // sharply, or jumps through 0, as sign(x) does
            function root(x) {
                var s = step(x);
                return !(Math.abs(f(x)) > 1e-3 * (Math.abs(f(x + s)) + Math.abs(f(x - s)))) && (smooth(x) || sided(x, 0, -1) || jumps(x - s, x + s));
            }

            if (Date.now() > stop) return;
            add(zeros(f, xs, y, tol).filter(root), function (x) { return { t: ['root'], x: x, y: 0, i: i }; });

            // three samples, the middle one higher or lower than both its neighbours, with no jump
            // between them: the golden section finds the top, or the bottom, between the outer two.
            // Not where they differ by no more than their rounding, as 1/√(1 + (x/1000)²) is 1 and a
            // hair under it by turns near 0 on a log scale: no top or bottom there, only the last digit
            for (k = 1; k < n; k++) {
                a = y[k - 1];
                b = y[k];
                d = y[k + 1];
                if (!isFinite(a) || !isFinite(b) || !isFinite(d) || Math.abs(b - a) > jump || Math.abs(d - b) > jump) continue;
                if (Math.abs(b - a) + Math.abs(d - b) <= 1e-15 * Math.max(Math.abs(a), Math.abs(b), Math.abs(d))) continue;
                if (b > a && b >= d) {
                    if (!jumpsAt(k - 1, k + 1)) highs.push(xs[k]);
                } else if (b < a && b <= d) {
                    (jumpsAt(k - 1, k + 1) ? drops : lows).push(xs[k]);
                }
            }
            // a lowest point where it jumps, kept only where it is 0, as x mod 3 at 3: a root, not a low
            if (drops.length <= KEY_MAX) drops.forEach(function (x) {
                var g = function (q) { var v = f(q); return isFinite(v) ? -v : -Infinity; }, top, best, r;
                if (Date.now() > stop) return;
                top = peak(g, x - step(x), x + step(x));
                best = g(top);
                r = snap(top, step(top) * 1e-4, function (q) { return g(q) >= best - 1e-15 * Math.max(1, Math.abs(best)); });
                if (c.at(r, deg, true) === 0) found.push({ t: ['root'], x: r, y: 0, i: i });
            });
            [[highs, 1, 'max'], [lows, -1, 'min']].forEach(function (kind) {
                var sign = kind[1];
                if (kind[0].length > KEY_MAX || Date.now() > stop) return;
                function g(x) {
                    var v = f(x);
                    return isFinite(v) ? sign * v : -Infinity;
                }
                add(kind[0].filter(function () { return Date.now() <= stop; }).map(function (x) {
                    var top = peak(g, x - step(x), x + step(x)), best = g(top), flat = level(g, top, best, step(x));
                    if (flat) top = (flat[0] + flat[1]) / 2;
                    return snap(top, flat ? (flat[1] - flat[0]) / 20 : step(top) * 1e-4, function (q) { return g(q) >= best - 1e-15 * Math.max(1, Math.abs(best)); });
                }).filter(function (x) { return smooth(x) || sided(x, f(x), 1); }), function (x) { // a sharp top too, 2 – |x|^0.05
                    var v = c.at(x, deg, true);
                    return { t: [v === 0 ? 'root' : kind[2]], x: x, y: v, i: i }; // a lowest point at 0, as x² has, is a root
                });
            });

            // two samples a few apart whose bends, their second differences, go opposite ways, with
            // no jump between: halving finds where the bend is 0, with the step of the samples and
            // then more finely. Not of a slope found by steps, whose bends its rounding makes
            if (!c.rough) {
                bends(y).forEach(function (h) {
                    var r = Date.now() <= stop && !jumpsAt(h[0] - 1, h[1] + 1) ? // a step is no bend
                            bisect(function (x) { return bend(x, step(x)); }, xs[h[0]], xs[h[1]], h[2]) : null, lo, hi, s;
                    if (r === null || !(Math.abs(bend(r, step(r))) <= h[3])) return;
                    s = step(r);
                    lo = fine(r - s);
                    hi = fine(r + s);
                    if (lo * hi < 0) r = bisect(fine, r - s, r + s, lo) || r;
                    hi = Math.abs(fine(r));
                    r = snap(r, s * 1e-6, function (q) { // as small, or as small as its rounding tells: 2, not 1.999999999987
                        return Math.abs(fine(q)) <= Math.max(hi, 2e-14 * (Math.abs(f(q - s / 2)) + Math.abs(f(q)) + Math.abs(f(q + s / 2))));
                    });
                    if (smooth(r) && !sameBend(r, s)) found.push({ t: ['infl'], x: r, y: c.at(r, deg, true), i: i });
                });
            }
            function bend(x, s) {
                return f(x - s) - 2 * f(x) + f(x + s);
            }
            // true if the curve bends the same way a tenth of a step either side of x, clearly more than
            // its rounding: no bend the other way there, only one found by a sharp point beside it, as
            // √|x| has at 0, which a step across makes look like one at 0.02
            function sameBend(x, s) {
                var l = bend(x - s / 10, s / 100), q = bend(x + s / 10, s / 100), tiny = 1e-12 * Math.abs(f(x));
                return l * q > 0 && Math.abs(l) > tiny && Math.abs(q) > tiny;
            }
            // the bend with a quarter of the step, and the part of it that the step makes taken away
            function fine(x) {
                return 16 * bend(x, step(x) / 4) - bend(x, step(x) / 2);
            }

            if (view.x0 <= 0 && view.x1 >= 0) found.push({ t: ['yint'], x: 0, y: c.at(0, deg, true), i: i });
        });

        // the places where the samples y bend the other way: [one before, one after, its bend, the
        // smaller of their bends]. A bend as small as the values' rounding is none, as of a line.
        // On a log scale, of samples unevenly apart in x, the bend in x as it is with the step there
        function bends(y) {
            var out = [], last = -1, b = [], k, p, q, r;
            for (k = 1; k < n; k++) {
                p = y[k - 1];
                q = y[k];
                r = y[k + 1];
                if (!isFinite(p) || !isFinite(q) || !isFinite(r) || Math.abs(q - p) > jump || Math.abs(r - q) > jump) {
                    last = -1;
                    continue;
                }
                b[k] = at.log ? 2 * ((r - q) / (xs[k + 1] - xs[k]) - (q - p) / (xs[k] - xs[k - 1])) / (xs[k + 1] - xs[k - 1]) * step(xs[k]) * step(xs[k]) : p - 2 * q + r;
                if (Math.abs(b[k]) <= 1e-11 * (Math.abs(p) + Math.abs(q) + Math.abs(r))) continue;
                if (last > 0 && k - last <= 4 && b[last] * b[k] < 0) out.push([last, k, b[last], Math.min(Math.abs(b[last]), Math.abs(b[k]))]);
                last = k;
            }
            return out.length > KEY_MAX ? [] : out;
        }

        curves.forEach(function (c, i) {
            curves.forEach(function (e, j) {
                if (!c || !e || j <= i) return;
                add(zeros(function (x) { return c.at(x, deg) - e.at(x, deg); }, xs, xs.map(function (x, k) {
                    return ys[i][k] - ys[j][k];
                }), tol), function (x) { return { t: ['cross'], x: x, y: c.at(x, deg, true), i: i, j: j }; });
            });
        });

        // each line of an equation, or of an inequality of two, and where the others of it hold
        function lines(r) {
            return r ? (r.parts || [r]).map(function (part, k) {
                return { at: part.at, k: k, ok: !r.parts ? function () { return true; } : function (x, y) {
                    return r.parts.every(function (q, l) { return l === k || holds(q, x, y, deg); });
                } };
            }) : [];
        }
        function mark(t, x, y, i, k, j) {
            var p = { t: [t], x: x, y: y, i: i };
            if (k) p.k = k;
            if (j !== undefined) p.j = j;
            return p;
        }

        (rels || []).forEach(function (r, i) {
            var ys = [], dy = (view.y1 - view.y0) / n;
            for (k = 0; k <= n; k++) ys.push(view.y0 + k * dy);
            lines(r).forEach(function (line) {
                var flat = function (x) { return line.at(x, 0, deg); }, up = function (y) { return line.at(0, y, deg); };
                zeros(flat, xs, xs.map(flat), tol).forEach(function (x) {
                    if (line.ok(x, 0)) found.push(mark('xint', x, 0, i, line.k));
                });
                if (view.x0 <= 0 && view.x1 >= 0) {
                    zeros(up, ys, ys.map(up), dy * 1e-6).forEach(function (y) {
                        if (line.ok(0, y)) found.push(mark('yint', 0, y, i, line.k));
                    });
                }
                curves.forEach(function (c, j) {
                    var on;
                    if (!c || j === i) return;
                    on = function (x) { return line.at(x, c.at(x, deg), deg); };
                    zeros(on, xs, xs.map(on), tol).forEach(function (x) {
                        var y = c.at(x, deg, true);
                        if (line.ok(x, y)) found.push(mark('cross', x, y, Math.min(i, j), 0, Math.max(i, j)));
                    });
                });
            });
        });

        // where two equations cross, or the two lines of an inequality of two: in each square of a
        // grid of 80 across where both change sign, Newton's steps for both at once
        (rels || []).forEach(function (r, i) {
            (rels || []).forEach(function (e, j) {
                if (!r || !e || j < i) return;
                lines(r).forEach(function (a) {
                    lines(e).forEach(function (b) {
                        if (j === i && b.k <= a.k) return;
                        crossings(a, b, view, deg).forEach(function (p) {
                            if (a.ok(p.x, p.y) && b.ok(p.x, p.y)) found.push(mark('cross', p.x, p.y, i, 0, j));
                        });
                    });
                });
            });
        });

        (planes || []).forEach(function (c, i) {
            var ends, m = 800, us = [], at = [], du, k2;
            if (!c || c.kind === 'seq' || c.kind === 'field') return; // a sequence is its dots, marks enough of themselves; a slope field has no marks
            ends = c.range(deg);
            du = (ends[1] - ends[0]) / m;
            for (k2 = 0; k2 <= m; k2++) {
                us.push(ends[0] + k2 * du);
                at.push(c.at(us[k2], deg));
            }
            function along(h, s, t) {
                zeros(h, us, s, du * 1e-6).forEach(function (u) {
                    var p = c.at(u, deg), q = { t: [t], x: +p[0].toPrecision(12), y: +p[1].toPrecision(12), i: i, u: u };
                    if (t === 'xint') q.y = 0;
                    if (t === 'yint') q.x = 0;
                    found.push(q);
                });
            }
            along(function (u) { return c.at(u, deg)[1]; }, at.map(function (p) { return p[1]; }), 'xint');
            along(function (u) { return c.at(u, deg)[0]; }, at.map(function (p) { return p[0]; }), 'yint');
            curves.forEach(function (f, j) {
                var h = function (u) { var p = c.at(u, deg); return p[1] - f.at(p[0], deg); };
                if (!f || j === i) return;
                zeros(h, us, us.map(h), du * 1e-6).forEach(function (u) {
                    var p = c.at(u, deg);
                    found.push({ t: ['cross'], x: p[0], y: f.at(p[0], deg, true), i: i, j: j, u: u });
                });
            });
            (rels || []).forEach(function (r, j) {
                lines(r).forEach(function (line) {
                    var h = function (u) { var p = c.at(u, deg); return line.at(p[0], p[1], deg); };
                    if (j === i) return;
                    zeros(h, us, us.map(h), du * 1e-6).forEach(function (u) {
                        var p = c.at(u, deg);
                        if (line.ok(p[0], p[1])) found.push({ t: ['cross'], x: p[0], y: p[1], i: i, j: j, u: u });
                    });
                });
            });
        });

        // in the view, and one point for each place: the minimum of x² – 3 is where it meets the y axis
        found = found.filter(function (p) {
            return isFinite(p.y) && p.y >= view.y0 && p.y <= view.y1 && p.x >= view.x0 && p.x <= view.x1;
        }).sort(function (p, q) { return p.x - q.x; });
        out = found.filter(function (p, at) {
            var same = found.slice(0, at).filter(function (q) {
                return q.i === p.i && Math.abs(q.x - p.x) < step(p.x) / 2 && Math.abs(q.y - p.y) <= 1e-9 * Math.max(1, Math.abs(p.y));
            })[0];
            if (same && same.t.indexOf(p.t[0]) < 0) same.t.push(p.t[0]);
            if (same && /^(root|yint|cross)$/.test(p.t[0]) && same.t.every(function (t) { return /^(min|max|infl)$/.test(t) || t === p.t[0]; })) {
                same.x = p.x; // found by halving, nearer than a top or a bend
                same.y = p.y;
            }
            return !same;
        });
        out.rough = Date.now() > stop && stop < start + TRACE_TIME;
        return out;
    }

    // The place on an equation of x and y nearest x, y, seen with pixels ux wide and uy high:
    // Newton's steps down the slope of the difference of its sides, in pixels, then x rounded
    // to what a pixel tells apart where the curve goes more across than up, else y, or by
    // round(value, pixel, 'x' or 'y') if given, and the other found again by halving, as short as it is as
    // good: (3, 4) on x² + y² = 25, not (2.9996, 4.0003). Null where it is not on the curve, as
    // where its sides only jump past each other, x = 1/y across y = 0
    function onRelation(rel, x, y, ux, uy, deg, round) {
        var a = x / ux, b = y / uy, h = 1e-3, k, f, gx, gy, n2, step, lo, hi, q, r, fr;
        function g(a, b) {
            return rel.at(a * ux, b * uy, deg);
        }
        for (k = 0; k < 40; k++) {
            f = g(a, b);
            gx = (g(a + h, b) - g(a - h, b)) / (2 * h);
            gy = (g(a, b + h) - g(a, b - h)) / (2 * h);
            n2 = gx * gx + gy * gy;
            if (!isFinite(f) || !isFinite(n2) || !n2) return null;
            if (f === 0) break;
            step = f / n2;
            a -= step * gx;
            b -= step * gy;
            if (Math.abs(step) * Math.sqrt(n2) < 1e-9) break;
        }
        f = g(a, b);
        lo = g(a - gx / Math.sqrt(n2), b - gy / Math.sqrt(n2));
        hi = g(a + gx / Math.sqrt(n2), b + gy / Math.sqrt(n2));
        if (!(lo * hi <= 0 && Math.abs(f) <= 1e-6 * (Math.abs(lo) + Math.abs(hi)))) return null;
        round = round || function (n, u) {
            q = Math.pow(10, Math.floor(Math.log10(u)));
            return +(Math.round(n / q) * q).toPrecision(12);
        };
        if (Math.abs(gy) >= Math.abs(gx)) { // across: x rounded, y found
            x = round(a * ux, ux, 'x');
            r = settle(function (t) { return rel.at(x, t, deg); }, b * uy, 4 * uy);
            return r === null ? { x: a * ux, y: b * uy } : { x: x, y: r };
        }
        y = round(b * uy, uy, 'y');
        r = settle(function (t) { return rel.at(t, y, deg); }, a * ux, 4 * ux);
        return r === null ? { x: a * ux, y: b * uy } : { x: r, y: y };

        // where f is 0 within d of t, by halving, as short as it is as good; null if it is not
        function settle(f, t, d) {
            var fa = f(t - d), fb = f(t + d), z;
            if (!(fa * fb <= 0)) return null;
            if (fa === 0) return t - d;
            z = bisect(f, t - d, t + d, fa);
            if (z === null) return null;
            fr = Math.abs(f(z));
            return snap(z, d * 1e-6, function (s) { return Math.abs(f(s)) <= fr; });
        }
    }

    // The slope of an equation of x and y at a place on it, dy/dx: its sides' difference changes
    // by x as much as by y the other way. Infinity where it goes straight up, as x = 3 does;
    // none where it has no slope to tell
    function relationSlope(rel, x, y, deg) {
        var hx = 1e-5 * Math.max(1, Math.abs(x)), hy = 1e-5 * Math.max(1, Math.abs(y)), fx, fy, m;
        function f(a, b) {
            return rel.at(a, b, deg);
        }
        fx = (f(x - 2 * hx, y) - 8 * f(x - hx, y) + 8 * f(x + hx, y) - f(x + 2 * hx, y)) / (12 * hx);
        fy = (f(x, y - 2 * hy) - 8 * f(x, y - hy) + 8 * f(x, y + hy) - f(x, y + 2 * hy)) / (12 * hy);
        if (!isFinite(fx) || !isFinite(fy) || (!fx && !fy)) return NaN;
        if (Math.abs(fy) <= 1e-9 * Math.abs(fx)) return Infinity;
        m = -fx / fy;
        return Math.abs(m) <= 1e-9 ? 0 : +m.toPrecision(10);
    }

    // The slope of a curve at x, dy/dx in the unit of x: from four values about it, and again
    // from four as close, which is as good as the two agree, to 10 digits at most; 0 where it
    // is 0 as far as they tell. Where the values are too far apart for that, as by the edge of
    // where the curve has values, ln x at 0.0001, or on a quick wave far out, sin x at 10^6,
    // it looks again a hundred and ten thousand times as close. None (NaN) where the curve has
    // no value at x; at a corner, as |x| at 0, where the slopes either side of x differ as much
    // however close they are, when on a smooth curve they come together; and where the two do
    // not agree to 3 digits, as at the upright tangent of x^(1/3) at 0
    function slope(c, x, deg) {
        var y = c.at(x, deg), h, m;
        if (!isFinite(y)) return NaN;
        for (h = 1e-4 * Math.max(1, Math.abs(x)); h >= 1e-8 * Math.max(1, Math.abs(x)); h /= 100) {
            m = slopeBy(c, x, deg, y, h);
            if (m !== undefined) return m;
        }
        return NaN;
    }

    // the slope as the values within 2h of x tell it; undefined where they cannot
    function slopeBy(c, x, deg, y, h) {
        var size, gap, near, m, n, digits;
        function f(d) {
            return c.at(x + d, deg);
        }
        function at(h) {
            return (f(-2 * h) - 8 * f(-h) + 8 * f(h) - f(2 * h)) / (12 * h);
        }
        size = Math.max(Math.abs(y), Math.abs(f(h)), Math.abs(f(-h)));
        gap = Math.abs(f(h) - 2 * y + f(-h)) / h;
        near = Math.abs(f(h / 10) - 2 * y + f(-h / 10)) / (h / 10);
        m = at(h);
        n = at(h / 2);
        if (!isFinite(gap) || !isFinite(near) || !isFinite(m) || !isFinite(n)) return undefined;
        if (gap > 1e-6 * size && near > gap / 2) return undefined; // a corner, or too far to tell
        // 0 as far as the values' rounding tells, some 10^-16 of them over h: not more, or a slope as
        // gentle as 1/√(1 + (x/1000)²) has at 1, -10^-6, would be 0
        if (Math.abs(n) <= 1e-12 * Math.abs(y) / h) return 0;
        // as many digits as the two agree to, and no more than the rounding leaves: -10^-7 of values
        // near 1, 10^-4 apart, is good to 4, however many more the two share
        digits = Math.floor(-Math.log10(Math.max(Math.abs(m - n), 4e-16 * size / h) / Math.abs(n)));
        return digits < 3 ? undefined : +n.toPrecision(Math.min(10, digits));
    }

    // The area under a curve from a to b, its integral: above the x axis it counts up, below
    // it down. Gauss and Kronrod's 15 values on each of 16 pieces, a piece halved again until
    // its two sums agree to 11 digits of the whole, or it is too small to halve; to 10 digits,
    // and 0 where it is 0 as far as that tells. None (NaN) where the curve has no value on the
    // way, as 1/x across 0, or where it does not settle in 20000 values, as sin(1/x) by 0.
    // Where an end has no value, or no end, as 1/√x and ln x at 0 or 1/√(1 – x²) at ±1, of u
    // from 0 to 1 instead, x = a + (b – a)(3u² – 2u³), its values close to the ends many and its
    // ends smooth: ∫ 1/√x from 0 to 1 is 2, ∫ sin(x)/x from 0 is as near as anywhere. A piece there
    // that has not settled when it can be halved no more, by more than is nothing to the whole, is
    // none: 1/x from 0 has no area. By such an end, other than 0, x – 10 is only as near as 10's
    // rounding, which leaves fewer digits: so worked out again from 11 pieces in place of 16, its values
    // elsewhere, as many digits as the two agree to; and by an end past ±1.5, no more than 10^-8 √e of it
    // leaves, the most it was found to be off: 1/√(x – 1000) from 1000 to 6 digits
    var KRONROD = [0.991455371120812639, 0.949107912342758525, 0.864864423359769073, 0.741531185599394440,
            0.586087235467691130, 0.405845151377397167, 0.207784955007898468, 0],
        KRONROD_WEIGHT = [0.022935322010529225, 0.063092092629978553, 0.104790010322250184, 0.140653259715525919,
            0.169004726639267903, 0.190350578064785410, 0.204432940075298892, 0.209482141084727828],
        GAUSS_WEIGHT = [0, 0.129484966168869693, 0, 0.279705391489276668, 0, 0.381830050505118945, 0, 0.417959183673469388];

    // hole, if given, is told where between the ends it has no value, x, or goes off without end, or that it is steep by an
    // end: -1 the first, 1 the last; ends: as by an end of no value
    function settled(c, a, b, deg, hole, ends) {
        var w = b - a, one, two, digits, e;
        function f(x) {
            var y = c.at(x, deg);
            if (hole && hole.x === undefined && !isFinite(y) && x > a && x < b) hole.x = x;
            return y;
        }
        if (!(isFinite(a) && isFinite(b))) return NaN;
        if (a === b) return 0;
        ends = ends || !isFinite(f(a)) || !isFinite(f(b));
        if (!ends) return added(0);
        one = added(1);
        two = isFinite(one) ? added(2) : NaN;
        if (!isFinite(two)) return NaN;
        digits = one === two ? 10 : Math.floor(-Math.log10(Math.abs(one - two) / Math.max(Math.abs(one), Math.abs(two))));
        if (digits < 3) return NaN; // the two not near enough to tell
        e = Math.max(isFinite(f(a)) ? 0 : Math.abs(a), isFinite(f(b)) ? 0 : Math.abs(b)); // the end of no value farthest from 0
        if (e > 1.5) digits = Math.min(digits, Math.max(3, Math.floor(-Math.log10(1e-8 * Math.sqrt(e))))); // and no more than its rounding leaves
        return Math.abs(one) <= 1e-10 * Math.abs(w) * Math.max(Math.abs(one), Math.abs(two), 1e-300) ? 0 : +one.toPrecision(Math.min(10, digits));

        // the sum, of x (kind 0), or of u from 16 pieces (1) or 11 (2); NaN where it has no value or does not settle
        function added(kind) {
            var left = 20000, n = kind === 2 ? 11 : 16, size = 0, sum = 0, edge = Math.max(1, Math.abs(a), Math.abs(b)),
                lo = kind ? 0 : a, hi = kind ? 1 : b, d = (hi - lo) / n, k, top = { y: -1 };
            // the x of u, near b worked out from b, not rounded onto it
            function at(u) {
                return u < 0.5 ? a + w * u * u * (3 - 2 * u) : b - w * (1 - u) * (1 - u) * (1 + 2 * u);
            }
            function g(u) {
                var x, y;
                if (!kind) return f(u);
                x = at(u);
                y = f(x);
                if (!isFinite(y) && (Math.abs(x - a) <= 1e-15 * Math.abs(a) || Math.abs(x - b) <= 1e-15 * Math.abs(b))) return 0; // as near an end as numbers go: its share none
                return y * 6 * w * u * (1 - u);
            }
            // the sum of Kronrod and how far Gauss's is from it, from a to b; NaN where a value is none
            function piece(a, b) {
                var m = (a + b) / 2, h = (b - a) / 2, kr = 0, ga = 0, k, y;
                left -= 15;
                for (k = 0; k < 8; k++) {
                    y = k < 7 ? g(m - h * KRONROD[k]) + g(m + h * KRONROD[k]) : g(m);
                    kr += KRONROD_WEIGHT[k] * y;
                    ga += GAUSS_WEIGHT[k] * y;
                }
                return { s: kr * h, off: Math.abs(kr - ga) * h };
            }
            function more(a, b, tol, deep) {
                var p = piece(a, b), m = (a + b) / 2;
                if (hole && !kind && isFinite(p.s) && !(Math.abs(p.s / (b - a)) <= top.y)) top = { y: Math.abs(p.s / (b - a)), x: m, h: (b - a) / 2 };
                if (left < 0 && hole && !kind && top.h < w / 1e5) peaked(top.x, top.h, 64); // too many values: maybe for a place it goes off at
                if (!isFinite(p.s) || left < 0) return NaN;
                if (p.off <= tol || m <= a || m >= b) return p.s;
                // by an end of no value, a piece nothing to the whole and as near it as numbers tell: by 10 of 1/√(x – 10),
                // its x – 10 only as near as 10's rounding, halved on it would not settle; none of one that is something, as by 0 of 1/x
                if (kind && p.off <= 1e-11 * size && Math.abs(at(b) - at(a)) <= 1e-9 * edge) return p.s;
                if (!deep && !kind && hole && peaked(m, (b - a) / 2, 32768)) return NaN;
                if (!deep) return kind && p.off > 1e-11 * size ? NaN : p.s;
                return more(a, m, tol / 2, deep - 1) + more(m, b, tol / 2, deep - 1);
            }
            for (k = kind ? 1 : 0; k <= (kind ? 4 * n - 1 : 4 * n); k++) size += Math.abs(g(lo + k * d / 4)) / (4 * n + 1); // how big the values are, for the digits
            if (!isFinite(size)) return NaN;
            if (!kind && hole && Math.abs(f(lo)) > 1e3 * Math.abs(f(lo + d / 4))) hole.end = -1; // far bigger at an end than by it
            else if (!kind && hole && Math.abs(f(hi)) > 1e3 * Math.abs(f(hi - d / 4))) hole.end = 1;
            if (hole && hole.end) return NaN;
            size *= Math.abs(hi - lo);
            for (k = 0; k < n; k++) sum += more(lo + k * d, k === n - 1 ? hi : lo + (k + 1) * d, 1e-11 * size / n, 30);
            if (!isFinite(sum)) return NaN;
            return kind ? sum : Math.abs(sum) <= 1e-10 * size ? 0 : +sum.toPrecision(10);
        }

        // True where the curve goes off without end by m, as 1/√|x| by 0, and not a jump: there far bigger than a little
        // to either side. hole.x is where: the place of its biggest value, or the round number there it has none at
        function peaked(m, h, times) {
            var far = h * times, from = Math.max(a, m - far), to = Math.min(b, m + far), k, x, y, u, t;
            function rises(way) { // nearer and nearer to m, each time bigger
                var big = Math.abs(f(m)), y = [far, far / 8, far / 64].map(function (d) { return Math.abs(f(m + way * d)); });
                return big > 1.2 * y[0] && y[2] > 1.03 * y[1] && y[1] > 1.03 * y[0];
            }
            if (hole.x !== undefined || hole.end) return true;
            if ((from > a && !rises(-1)) || (to < b && !rises(1)) || (from <= a && to >= b)) return false;
            if (from <= a || to >= b) return !!(hole.end = from <= a ? -1 : 1); // by an end, as of 1/x from 10^-300: as an end of no value
            for (k = 0; k < 100 && hole.x === undefined; k++) {
                x = to - (to - from) * 0.618033988749895;
                y = from + (to - from) * 0.618033988749895;
                u = Math.abs(f(x));
                t = Math.abs(f(y));
                if (u > t) to = y; else from = x;
            }
            if (hole.x !== undefined) return true;
            x = (from + to) / 2;
            for (k = 0; k < 16 && hole.x === undefined; k++) f(k ? +x.toPrecision(k) : 0);
            if (hole.x === undefined || Math.abs(hole.x - m) > far) hole.x = x;
            return true;
        }
    }

    // That area, across a place alone where the curve has no value, sin(x)/x at 0, or goes off without end, 1/√|x|: the
    // sum of the areas to either side of it, none where one has none, as of 1/x. Not across a stretch of no value
    function holed(c, a, b, deg, most) {
        var hole = {}, n = settled(c, a, b, deg, hole), x = hole.x, near = (b - a) * 1e-7, one, two, k, round;
        if (hole.end) { // as by an end of no value; else what is close by that end, a jump or a steep fall there, apart from the rest
            n = settled(c, a, b, deg, null, true);
            x = hole.end < 0 ? a + (b - a) / 256 : b - (b - a) / 256;
            if (isFinite(n) || !most || !(x > a && x < b)) return n;
            one = holed(c, a, x, deg, most - 1);
            two = isFinite(one) ? holed(c, x, b, deg, most - 1) : NaN;
            return addedUp([one, two]);
        }
        if (isFinite(n) || x === undefined || !most || !(x - near > a && x + near < b) || !isFinite(c.at(x - near, deg)) || !isFinite(c.at(x + near, deg))) return n;
        for (k = 1; k < 16; k++) { // the round number it is, not one beside it that rounds to it
            round = +hole.x.toPrecision(k);
            if (Math.abs(round - x) > 1e-15 * Math.abs(x) || isFinite(c.at(round, deg))) continue;
            x = round;
            break;
        }
        one = toward(a, most);
        two = isFinite(one) ? toward(b, most) : NaN;
        return addedUp([one, two]);

        // from x to there: with another such place on the way, half of it at a time
        function toward(end, left) {
            var n = settled(c, Math.min(x, end), Math.max(x, end), deg, null, true), m = (x + end) / 2, rest;
            if (isFinite(n) || !left) return n;
            rest = holed(c, Math.min(m, end), Math.max(m, end), deg, left - 1);
            return isFinite(rest) ? addedUp([toward(m, left - 1), rest]) : NaN;
        }
    }

    // numbers of 10 digits added up, to as many; 0 where they leave no more than their rounding
    function addedUp(list) {
        var n = list.reduce(function (sum, x) { return sum + x; }, 0), size = list.reduce(function (sum, x) { return sum + Math.abs(x); }, 0);
        return Math.abs(n) <= 2e-10 * size ? 0 : +n.toPrecision(10);
    }

    // The area under a curve from a to b, either of them maybe ∞, as settled finds it. A curve kept to a part of x,
    // x^2 {0 < x < 3}, or in pieces with none for some, has none outside it: the area is of the parts there are,
    // and none (NaN) where there is no part of it
    function area(c, a, b, deg) {
        var n;
        if (isNaN(a) || isNaN(b)) return NaN;
        if (a === b) return 0;
        if (a > b) {
            n = area(c, b, a, deg);
            return n ? -n : n;
        }
        n = parts(c, a, b, deg);
        return n.length ? addedUp(n) : NaN;
    }

    // the areas of the parts there are of a curve from a to b
    function parts(c, a, b, deg) {
        var out = [], cut = c.cut, stops, far, runs = 2000, from = null, k, x, last, on, was;
        if (!isFinite(a) || !isFinite(b)) { // by tens, so that a narrow curve far out is not missed, then all the rest
            stops = [-1000, -100, -10, -1, 0, 1, 10, 100, 1000].filter(function (x) { return x > a && x < b; });
            if (isFinite(a)) stops.unshift(a);
            if (isFinite(b)) stops.push(b);
            for (k = 1; k < stops.length; k++) out = out.concat(parts(c, stops[k - 1], stops[k], deg));
            far = Math.max(1000, Math.abs(stops[0]), Math.abs(stops[stops.length - 1]));
            if (a === -Infinity) out = out.concat(rest(-1, stops[0]));
            if (b === Infinity) out = out.concat(rest(1, stops[stops.length - 1]));
            return out;
        }
        if (!cut) return [holed(c, a, b, deg, 8)];
        function edge(yes, no) { // where it ends, between a place in it and one out
            var i, m;
            for (i = 0; i < 80; i++) {
                m = (yes + no) / 2;
                if (m === yes || m === no) break;
                if (cut.on(m, deg)) yes = m; else no = m;
            }
            if (Math.abs(yes) < 1e-14 * (b - a)) return 0;
            return Math.abs(+yes.toPrecision(14) - yes) < 1e-14 * Math.max(1, Math.abs(yes)) ? +yes.toPrecision(14) : yes;
        }
        for (k = 0; k <= runs; k++) {
            x = k === runs ? b : a + (b - a) * k / runs;
            on = cut.on(x, deg);
            if (on && !was) from = k ? edge(x, last) : a;
            if (!on && was) out = out.concat(from < edge(last, x) ? parts(cut.of, from, edge(last, x), deg) : []);
            last = x;
            was = on;
        }
        return was && from < b ? out.concat(parts(cut.of, from, b, deg)) : out;

        // from a place on to ∞ (way 1) or -∞ (-1): x = far/v, v from 0 to 1, after what is between that place and far
        function rest(way, start) {
            var of = {
                    at: function (v) { return v ? (cut ? cut.of : c).at(way * far / v, deg) * far / (v * v) : NaN; }
                }, all = way * start < far ? parts(c, Math.min(start, way * far), Math.max(start, way * far), deg) : [];
            if (cut) of.cut = { of: { at: of.at }, on: function (v) { return v > 0 && cut.on(way * far / v, deg); } };
            return all.concat(parts(of, 0, 1, deg));
        }
    }

    // a curve without what keeps it to a part of x, and where it is kept to: { at, on }
    function uncut(c) {
        var of = c.cut ? uncut(c.cut.of) : null;
        return !of ? { at: c.at, on: function () { return true; } } :
            { at: of.at, on: function (x, deg) { return c.cut.on(x, deg) && of.on(x, deg); } };
    }

    // The area between two curves from a to b, all of it counted up, whichever is above; of one alone, all between it
    // and the x axis, that below as well
    function areaBetween(c, low, a, b, deg) {
        var f = uncut(c), g = low ? uncut(low) : { at: function () { return 0; }, on: function () { return true; } }, of = {
            at: function (x, deg) { return Math.abs(f.at(x, deg) - g.at(x, deg)); }
        }, stops, list;
        if (c.cut || low && low.cut) of.cut = { of: { at: of.at }, on: function (x, deg) { return f.on(x, deg) && g.on(x, deg); } };
        stops = of.cut || !(isFinite(a) && isFinite(b)) ? null : crossings();
        if (!stops || stops.length < 3) return area(of, a, b, deg);
        list = stops.slice(1).map(function (x, k) { return x > stops[k] ? area(of, stops[k], x, deg) : 0; });
        return list.every(isFinite) ? addedUp(list) : NaN;

        // a, b and where one goes over the other between them: a corner of what is added up, which is quicker found first,
        // as of sin(20x) and cos(20x), than halved down to. Null where they have no value at one of the places looked at
        function crossings() {
            var out = [a], n = 1000, k, i, x, y, last = null, was, lo, hi, m;
            function apart(x) {
                return f.at(x, deg) - g.at(x, deg);
            }
            for (k = 0; k <= n; k++) {
                x = k === n ? b : a + (b - a) * k / n;
                y = apart(x);
                if (!isFinite(y)) return null;
                if (last !== null && y * was < 0) {
                    lo = last;
                    hi = x;
                    for (i = 0; i < 60; i++) {
                        m = (lo + hi) / 2;
                        if (m <= lo || m >= hi) break;
                        if (apart(m) * was > 0) lo = m; else hi = m;
                    }
                    out.push(hi);
                }
                if (y || last === null) was = y || was;
                last = x;
            }
            return out.concat(b);
        }
    }

    // Of a polar curve, what its line from 0 sweeps over from the angle a to b: ∫ r²/2 dθ, nothing where it has no r, as
    // r = sqrt(16cos(2θ)) between its loops. What it goes over twice is counted twice
    function polarArea(c, a, b, deg) {
        var k = Math.PI / [Math.PI, 180, 200][deg || 0];
        return area({
            at: function (u) {
                var p = c.at(u, deg), r = p[0] * p[0] + p[1] * p[1];
                return isNaN(r) ? 0 : r * k / 2;
            }
        }, a, b, deg);
    }

    // how far the angle of a polar curve goes till it is drawn once: [from, to], half its range where the other half goes
    // over it again, as of r = 2cos(θ) and r = cos(3θ)
    function polarOnce(c, deg) {
        var ends = c.range(deg), half = (ends[1] - ends[0]) / 2, k, p, q, same = half > 0;
        for (k = 0; k < 32 && same; k++) {
            p = c.at(ends[0] + half * (k + 0.37) / 32, deg);
            q = c.at(ends[0] + half * (k + 0.37) / 32 + half, deg);
            same = isNaN(p[0]) ? isNaN(q[0]) : Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-9 * Math.max(1, Math.hypot(p[0], p[1]));
        }
        return same ? [ends[0], ends[0] + half] : ends;
    }

    // The angle, from from to to, at which a polar curve goes past x, y as seen from 0, the nearest past it: { u, r };
    // null where x, y is not inside it
    function polarPast(c, x, y, from, to, deg) {
        var half = [Math.PI, 180, 200][deg || 0], turn = Math.atan2(y, x) * half / Math.PI, away = Math.hypot(x, y), best = null, n, u, p, r;
        for (n = Math.ceil((from - turn) / half - 1e-9); n <= (to - turn) / half + 1e-9 && n < 2000; n++) {
            u = Math.max(from, Math.min(to, turn + n * half));
            p = c.at(u, deg);
            r = Math.hypot(p[0], p[1]);
            if (p[0] * x + p[1] * y > 0 && r >= away && (!best || r < best.r * (1 - 1e-9))) best = { u: u, r: r }; // the first of two laps over the same
        }
        return best;
    }

    // how many times the sides of a polygon go round x, y: 0 outside it
    function winding(places, x, y) {
        return places.reduce(function (n, p, k) {
            var q = places[(k + 1) % places.length], at;
            if ((p[0] <= x) === (q[0] <= x)) return n;
            at = p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]);
            return at > y ? n + (q[0] > p[0] ? 1 : -1) : n;
        }, 0);
    }

    // The area of a polygon from x = a to b, all that is inside its sides once, also where they cross: between each two
    // of the x of its corners and crossings its sides are straight, so what is inside there is as wide as in the middle
    function polygonArea(places, a, b) {
        var sides = places.map(function (p, k) { return [p, places[(k + 1) % places.length]]; }).filter(function (s) { return s[0][0] !== s[1][0]; }),
            stops = [a, b], sum = 0;
        if (!places.every(function (p) { return isFinite(p[0]) && isFinite(p[1]); })) return NaN;
        function slopeOf(s) {
            return (s[1][1] - s[0][1]) / (s[1][0] - s[0][0]);
        }
        places.forEach(function (p) { stops.push(p[0]); });
        sides.forEach(function (s, i) {
            sides.slice(i + 1).forEach(function (t) {
                var m = slopeOf(s) - slopeOf(t);
                if (m) stops.push((t[0][1] - s[0][1] + slopeOf(s) * s[0][0] - slopeOf(t) * t[0][0]) / m);
            });
        });
        stops = stops.filter(function (x) { return x >= a && x <= b; }).sort(function (p, q) { return p - q; });
        stops.forEach(function (x, k) {
            var m = k && (stops[k - 1] + x) / 2, round = 0, from;
            if (!k || x === stops[k - 1]) return;
            sides.filter(function (s) { return (s[0][0] <= m) !== (s[1][0] <= m); }).map(function (s) {
                return { y: s[0][1] + slopeOf(s) * (m - s[0][0]), way: s[1][0] > s[0][0] ? 1 : -1 };
            }).sort(function (p, q) { return p.y - q.y; }).forEach(function (s) {
                if (!round) from = s.y;
                round += s.way;
                if (!round) sum += (s.y - from) * (x - stops[k - 1]);
            });
        });
        return +sum.toPrecision(12);
    }

    // the y of a curve of t at x, between two places of it { t, x, y }, one to either side of x
    function yBetween(c, p, q, x, size, deg) {
        var a = p.t, b = q.t, fa = p.x - x, fb = q.x - x, i, m, f, side = 0;
        for (i = 0; i < 60 && Math.abs(b - a) > 1e-15 * Math.abs(b); i++) {
            m = i % 8 === 7 ? (a + b) / 2 : (a * fb - b * fa) / (fb - fa);
            if (!(m > a && m < b)) m = (a + b) / 2;
            f = c.at(m, deg)[0] - x;
            if (Math.abs(f) <= 1e-15 * size) return c.at(m, deg)[1];
            if ((f > 0) === (fb > 0)) {
                b = m;
                fb = f;
                if (side === -1) fa /= 2;
                side = -1;
            } else {
                a = m;
                fa = f;
                if (side === 1) fb /= 2;
                side = 1;
            }
        }
        return c.at((a + b) / 2, deg)[1];
    }

    // A curve of t that goes only one way in x, as a cycloid (t - sin t, 1 - cos t) or (t, t^2), as a curve of x, for the
    // area under it, kept to the x it has; else null
    function curveOfX(c, deg) {
        var ends = c.range(deg), n = Math.min(8000, Math.max(1000, Math.ceil(1000 * (ends[1] - ends[0]) / [2 * Math.PI, 360, 400][deg || 0]))), list = [], size = 0, k, p, t;
        if (!(ends[1] > ends[0])) return null;
        for (k = 0; k <= n; k++) {
            t = k === n ? ends[1] : ends[0] + (ends[1] - ends[0]) * k / n;
            p = c.at(t, deg);
            if (!isFinite(p[0]) || !isFinite(p[1])) return null;
            list.push({ t: t, x: p[0], y: p[1] });
            size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]));
        }
        if (list[n].x < list[0].x) list.reverse();
        if (list.some(function (p, k) { return k && p.x < list[k - 1].x - 1e-13 * size; }) || !(list[n].x - list[0].x > 1e-9 * size)) return null;
        function at(x) {
            var i = 0, j = n, m, p, q;
            if (Math.abs(x - list[0].x) <= 1e-13 * size) return list[0].y; // its ends, however they are rounded
            if (Math.abs(x - list[n].x) <= 1e-13 * size) return list[n].y;
            if (!(x >= list[0].x && x <= list[n].x)) return NaN;
            while (j - i > 1) {
                m = (i + j) >> 1;
                if (list[m].x <= x) i = m; else j = m;
            }
            p = list[i];
            q = list[j];
            return p.x === x ? p.y : q.x === x ? q.y : p.t < q.t ? yBetween(c, p, q, x, size, deg) : yBetween(c, q, p, x, size, deg);
        }
        return { at: at, cut: { of: { at: at }, on: function (x) { return x >= list[0].x && x <= list[n].x; } } };
    }

    // What a curve of t goes round, (3cos t, 3sin t), if it ends where it starts, else null: places, along it, and area(a, b), all
    // inside it once from x = a to b, also where it crosses itself. Its farthest left and right are among the places, so that
    // between two of them it goes one way in x, and is at an x at most once
    function closedCurve(c, deg) {
        var ends = c.range(deg), turn = [2 * Math.PI, 360, 400][deg || 0], n = Math.min(8000, Math.max(1000, Math.ceil(1000 * (ends[1] - ends[0]) / turn))), list = [], size, k;
        function place(t) {
            var p = c.at(t, deg);
            return { t: t, x: p[0], y: p[1] };
        }
        if (!(ends[1] > ends[0])) return null;
        for (k = 0; k <= n; k++) list.push(place(k === n ? ends[1] : ends[0] + (ends[1] - ends[0]) * k / n));
        if (!list.every(function (p) { return isFinite(p.x) && isFinite(p.y); })) return null;
        size = Math.max.apply(null, list.map(function (p) { return Math.max(Math.abs(p.x), Math.abs(p.y)); }));
        if (!size || Math.abs(list[0].x - list[n].x) > 1e-9 * size || Math.abs(list[0].y - list[n].y) > 1e-9 * size) return null;
        list = list.reduce(function (out, p, k) { // farther left or right than both beside it: the farthest there
            var a = list[k - 1], b = list[k + 1], way = a && b ? (p.x >= a.x && p.x >= b.x ? 1 : p.x <= a.x && p.x <= b.x ? -1 : 0) : 0, q;
            if (way) {
                q = place(peak(function (t) { return way * c.at(t, deg)[0]; }, a.t, b.t));
                if ((q.x - p.x) * way > 0) {
                    out.push(q.t < p.t ? q : p, q.t < p.t ? p : q);
                    return out;
                }
            }
            out.push(p);
            return out;
        }, []);
        return {
            places: list.map(function (p) { return [p.x, p.y]; }),
            area: function (a, b) { // from each farthest left or right to the next, where it goes straight up, as by an end of no value
                var stops = list.filter(function (p, k) {
                        var q = list[k ? k - 1 : list.length - 2], r = list[k < list.length - 1 ? k + 1 : 1];
                        return (p.x - q.x) * (r.x - p.x) <= 0 && p.x > a && p.x < b;
                    }).map(function (p) { return p.x; }).concat(a, b).sort(function (p, q) { return p - q; }), of = {
                    at: function (x) {
                        var on = [], round = 0, sum = 0, from, k;
                        for (k = 1; k < list.length; k++) {
                            if ((list[k - 1].x <= x) !== (list[k].x <= x)) on.push({ y: yBetween(c, list[k - 1], list[k], x, size, deg), way: list[k].x > list[k - 1].x ? 1 : -1 });
                        }
                        on.sort(function (p, q) { return p.y - q.y; }).forEach(function (p) {
                            if (!round) from = p.y;
                            round += p.way;
                            if (!round && p.y - from > 1e-12 * size) sum += p.y - from;
                        });
                        return sum;
                    }
                };
                stops = stops.filter(function (x, k) { return !k || x - stops[k - 1] > 1e-12 * size; });
                return addedUp(stops.slice(1).map(function (x, k) {
                    var n = settled(of, stops[k], x, deg, null, true);
                    return isFinite(n) ? n : holed(of, stops[k], x, deg, 4);
                }));
            }
        };
    }

    // a polygon's places, only what is from x = a to b
    function polygonPart(places, a, b) {
        [[a, 1], [b, -1]].forEach(function (end) {
            var out = [];
            places.forEach(function (p, k) {
                var q = places[(k + 1) % places.length], pin = (p[0] - end[0]) * end[1] >= 0, qin = (q[0] - end[0]) * end[1] >= 0;
                if (pin) out.push(p);
                if (pin !== qin) out.push([end[0], p[1] + (q[1] - p[1]) * (end[0] - p[0]) / (q[0] - p[0])]);
            });
            places = out;
        });
        return places;
    }

    // Where a region is in y at x, between lo and hi, in is how far into it a place is (within):
    // [from, to] for each run of it, from samples, and from the top of in between two of them
    // where it comes near, so a thin end of it is not missed; its ends found by halving. A run
    // that goes past lo or hi is to -Infinity or Infinity
    function spans(into, x, lo, hi) {
        var n = 100, dy = (hi - lo) / n, at = [], out = [], k, y, top, start = null;
        function g(y) {
            var v = into(x, y);
            return isNaN(v) ? -Infinity : v;
        }
        for (k = 0; k <= n; k++) {
            y = lo + k * dy;
            at.push({ y: y, v: g(y) });
        }
        // a high of in that is still out, between two lower: the top of in there, which may be in
        at = at.reduce(function (list, p, k) {
            var a = at[k - 1], b = at[k + 1], m;
            if (a && b && p.v <= 0 && p.v >= a.v && p.v >= b.v && isFinite(p.v)) {
                top = peak(g, a.y, b.y);
                m = g(top);
                if (m > 0) {
                    list.push(top < p.y ? { y: top, v: m } : p);
                    list.push(top < p.y ? p : { y: top, v: m });
                    return list;
                }
            }
            list.push(p);
            return list;
        }, []);
        // and between two both out, or both in, the way it goes at each telling of a top or a low between them: a part thinner
        // than from one to the next, as the loop of x³ + y³ = 6xy close to 0, or a gap as thin
        at = at.reduce(function (list, q, k) {
            var p = at[k - 1], way = p && (p.v > 0) === (q.v > 0) && isFinite(p.v) && isFinite(q.v) ? (p.v > 0 ? -1 : 1) : 0, e = dy * 1e-6, m;
            if (way && (g(p.y + e) - p.v) * way > 0 && (g(q.y - e) - q.v) * way > 0) {
                top = peak(function (y) { return way * g(y); }, p.y, q.y);
                m = g(top);
                if ((m > 0) !== (p.v > 0)) list.push({ y: top, v: m });
            }
            list.push(q);
            return list;
        }, []);
        at.forEach(function (p, k) {
            var q = at[k - 1], e;
            if (!k) {
                if (p.v > 0) start = -Infinity;
                return;
            }
            if ((p.v > 0) === (q.v > 0)) return;
            e = edge(q, p);
            if (p.v > 0) start = e;
            else {
                out.push([start, e]);
                start = null;
            }
        });
        if (start !== null) out.push([start, Infinity]);
        return out;

        // where in turns between two places, one in and one out
        function edge(p, q) {
            var a = p.y, b = q.y, inA = p.v > 0, m, i;
            if (p.v && q.v && isFinite(p.v) && isFinite(q.v)) { // one of 0, right on its edge, has no side to halve from
                m = bisect(g, a, b, p.v);
                if (m !== null) return m;
            }
            for (i = 0; i < 80; i++) {
                m = (a + b) / 2;
                if (m <= a || m >= b) break;
                if ((g(m) > 0) === inA) a = m; else b = m;
            }
            return (a + b) / 2;
        }
    }

    // Of a region, what goes on without end apart from the part x0, y0 is in: the loop of x³ + y³ = 6xy has an area, though
    // under its arm, at the same x, is as much inside it. As keep(x, runs), which gives the runs of spans at x but those;
    // null if there are none to leave out, or x0, y0 is in such a part itself. Told by columns from a to b, the runs of two
    // side by side of one part where they have more than a hair in common
    function regionKeep(into, a, b, lo, hi, x0, y0) {
        var from = Math.min(a, x0), to = Math.max(b, x0), n = 200, dx = (to - from) / n, cols = [], all = [], start = null, k;
        if (!(dx > 0)) return null;
        function common(p, q) {
            return Math.min(p.s[1], q.s[1]) - Math.max(p.s[0], q.s[0]);
        }
        function root(p) {
            while (p.up) p = p.up;
            return p;
        }
        function column(x) {
            cols.push({ x: x, runs: spans(into, x, lo, hi).map(function (s) {
                var p = { s: s, up: null, open: !isFinite(s[1] - s[0]) };
                all.push(p);
                return p;
            }) });
        }
        for (k = 0; k <= n; k++) {
            column(from + k * dx);
            if (from + k * dx < x0 && from + (k + 1) * dx > x0) column(x0);
        }
        if (!all.some(function (p) { return p.open; })) return null;
        cols.forEach(function (col, k) {
            if (Math.abs(col.x - x0) < dx * 1e-6) start = start || col.runs.filter(function (p) { return p.s[0] <= y0 && y0 <= p.s[1]; })[0];
            col.runs.forEach(function (p) {
                (k ? cols[k - 1].runs : []).forEach(function (q) {
                    var i = root(p), j = root(q);
                    if (common(p, q) <= dx / 2 || i === j) return;
                    j.up = i;
                    i.open = i.open || j.open;
                });
            });
        });
        if (!start || root(start).open) return null;
        return function (x, runs) {
            var i = 0, j = cols.length - 1, m, near;
            while (j - i > 1) { // the columns to either side of x
                m = (i + j) >> 1;
                if (cols[m].x <= x) i = m; else j = m;
            }
            near = cols[i].runs.concat(cols[j].runs);
            return runs.filter(function (s) {
                var best = null;
                if (!isFinite(s[1] - s[0])) return false;
                near.forEach(function (p) {
                    var c = common({ s: s }, p);
                    if (!best || c > best.c) best = { c: c, p: p };
                });
                return !best || !root(best.p).open;
            });
        };
    }

    // The area of a region from x = a to b: the lengths of its runs in y at each x, between lo and
    // hi, as spans finds them, added up by area. None (NaN) where it goes on past lo or hi, but for what keep leaves out
    function regionArea(into, a, b, lo, hi, deg, keep) {
        return area({
            at: function (x) {
                var runs = spans(into, x, lo, hi);
                return (keep ? keep(x, runs) : runs).reduce(function (sum, s) { return sum + (s[1] - s[0]); }, 0);
            }
        }, a, b, deg);
    }

    // ---------- history ---------- //

    // the units the functions of an angle in the expression were worked out in
    function units(n, found) {
        found = found || {};
        if (n) {
            if (n.deg !== undefined) found[n.deg === 2 ? 'Grad' : n.deg ? 'Deg' : 'Rad'] = true;
            units(n.arg, found);
            units(n.l, found);
            units(n.r, found);
        }
        return found;
    }

    // the text of what show prints, without tags: superscript characters stand in for them
    function asPlain(print) {
        return print().replace(/<[^>]+>/g, '');
    }

    // an expression node in the shape parse gives, so type can enter it again
    function typable(n) {
        switch (n.t) {
            case 'num': return { t: 'num', v: n.v, whole: !n.typed }; // a computed number is not typed
            case 'const': return { t: 'const', v: n.name };
            case 'fn': return { t: 'fn', key: n.name, arg: typable(n.arg), deg: n.deg };
            case 'post': return { t: 'post', key: n.op, arg: typable(n.arg), share: n.share };
            case 'inv': return { t: 'fn', key: '1/x', arg: typable(n.arg) };
            case 'pow': return { t: 'fn', key: n.base === 'e' ? 'ex' : n.base + 'x', arg: typable(n.arg) };
            case 'neg': return { t: 'neg', arg: typable(n.arg) };
            case 'group': return { t: 'group', arg: typable(n.arg), open: !!n.auto }; // '=' closes it again
        }
        return { t: 'bin', op: n.op, l: typable(n.l), r: n.r && typable(n.r) };
    }

    // ---------- editing ---------- //

    // While the cursor is inside the equation, keys write at the cursor as
    // the equation reads: sin writes sin(, x² writes ². Each piece the cursor
    // steps over holds the tokens parse reads (p): a digit, an operator, a
    // function with its bracket, or a computed number, which stays whole

    // how a token is shown
    function look(t) {
        switch (t.t) {
            case 'num': return t.whole ? short(t.v) : t.v;
            case 'const': return t.v;
            case 'sup': return '<sup>' + t.v + '</sup>';
            case 'fn': return t.v === 'logy' ? 'log<sub>' + (t.b === null ? 'y' : t.b) + '</sub>' : NAME[t.v] || t.v;
        }
        if (t.v === 'EE') return 'ᴇ';
        if (t.v === 'logy') return ' log<sub>y</sub> ';
        if (t.v === '√') return '<span class="calc-sq">√</span>'; // drawn, as the √ of the font reads as a V
        if (t.v === '-') return t.c === '-' ? '-' : ' – '; // a sign, or a subtraction
        if (t.v === '÷' && t.c === '/') return '/';
        return /^(\+|×|÷|nCr|nPr|mod|gcd|lcm)$/.test(t.v) ? ' ' + t.v + ' ' : t.v;
    }

    // a plain piece as it is shown; a template as it is drawn
    function html(piece) {
        return piece.s ? drawPiece(piece, [], 0, null) : piece.p.map(look).join('');
    }

    // the shown text of a piece: the superscripts as characters
    function untag(s) {
        return s.replace(/<sub>(\d+|y)<\/sub>/g, function (m, d) {
            return d === 'y' ? 'ᵧ' : d.replace(/./g, function (c) { return SUB.charAt(c); });
        }).replace(/<sup>(-?\d+|x)<\/sup>/g, function (m, d) {
            return d === 'x' ? 'ˣ' : d.replace(/./g, function (c) { return SUPER.charAt('0123456789-'.indexOf(c)); });
        }).replace(/<[^>]+>/g, '');
    }

    // ---------- the line as a tree, while it is edited ---------- //

    // A row is a list of pieces. A plain piece holds the tokens parse reads (p): a digit, an
    // operator, a computed number. A template holds its boxes (b), each a row of its own:
    //   s 'fn'    k sin, ln, abs and the like: b [its number]
    //   s 'root'  k '√' or '∛', its root of 3 fixed: b [under it]; k 'x√y': b [the root, under it]
    //   s 'pow'   b [the power] of what is before it
    //   s 'logb'  b [base, number]
    //   s 'tpl'   k nCr, nPr, mod, gcd, lcm or EE, pressed with no number before: b [left, right]
    //   s 'box'   b [a number still to be entered], as of x² or 1/x pressed first
    //   s 'frac'  b [top, bottom]: a division in fraction mode, drawn one over the other
    // The cursor is at e.at in the row e.path leads to: the template and box of each row on the way
    var TEMPLATE_OPS = /^(nCr|nPr|mod|gcd|lcm|EE)$/, CARET = '<span class="calc-cursor"></span>',
        INFIX_KEYS = /^([+×÷–]|mod|nCr|nPr|gcd|lcm|EE)$/, // the keys of an operator between two numbers
        INFIX_PIECES = /^([+×÷-]|mod|nCr|nPr|gcd|lcm|EE)$/; // and what they write

    function tok(v, c) {
        return { t: 'op', v: v, c: c || v };
    }

    function digitPieces(s) {
        return s.split('').map(function (c) { return { p: [{ t: 'num', v: c, d: 1 }] }; });
    }

    function digitPiece(p) {
        return !p.s && p.p.length === 1 && !!p.p[0].d;
    }

    function opPiece(p, re) {
        return !p.s && p.p.length === 1 && p.p[0].t === 'op' && re.test(p.p[0].v);
    }

    // the number of pieces in a row, those in its templates as well
    function rowSize(row) {
        return row.reduce(function (n, p) { return n + 1 + (p.s ? p.b.reduce(function (m, r) { return m + rowSize(r); }, 0) : 0); }, 0);
    }

    function rowIn(list, path) {
        var row = list, i;
        for (i = 0; i < path.length; i++) row = row[path[i].i].b[path[i].k];
        return row;
    }

    function pathKey(path) {
        return path.map(function (s) { return s.i + ':' + s.k; }).join('/');
    }

    // a path from its key, if it leads to a box of the list
    function pathOf(list, key) {
        var path = [], row = list, ok = true;
        if (key) {
            key.split('/').forEach(function (part) {
                var m = /^(\d+):(\d+)$/.exec(part), p = m && row[+m[1]];
                if (!ok || !p || !p.s || !p.b[+m[2]]) {
                    ok = false;
                    return;
                }
                path.push({ i: +m[1], k: +m[2] });
                row = p.b[+m[2]];
            });
        }
        return ok ? path : null;
    }

    // true if the cursor's path goes through the box at path
    function goesThrough(cur, path) {
        var a = pathKey(cur), b = pathKey(path);
        return a === b || (b !== '' && a.indexOf(b + '/') === 0) || (b === '' && a !== '');
    }

    // the digits of a row that is a whole number and nothing else, typed or computed, else null
    function digitsOf(row) {
        var d = '';
        if (row.length === 1 && !row[0].s && row[0].p.length === 1 && row[0].p[0].t === 'num') d = row[0].p[0].v;
        else if (!row.every(function (p) { return digitPiece(p) && (d += p.p[0].v); })) return null;
        return /^\d+$/.test(d) ? d : null;
    }

    function bracketed(row) {
        return [tok('(')].concat(unpiece(row), [tok(')')]);
    }

    // a box in a function's own brackets: sin(30), and sin(30) again for one with its brackets typed
    function enclosed(row) {
        return row.length > 1 && bare(row) !== row ? unpiece(row) : bracketed(row);
    }

    // a row that holds one number alone, which needs no brackets: 25, π, sin(30), ³√8
    function atomic(row) {
        var p = row[0];
        if (!row.length) return false;
        if (row.every(digitPiece)) return true;
        if (row.length !== 1) return false;
        return p.s ? !/^(pow|tpl|box|frac)$/.test(p.s) : p.p.length === 1 && (p.p[0].t === 'const' || p.p[0].t === 'num');
    }

    // a box as it is written next to an operator or under a root: in brackets if more than a
    // number, and not in brackets already
    function grouped(row) {
        return atomic(row) || (row.length > 1 && bare(row) !== row) ? unpiece(row) : bracketed(row);
    }

    // the tokens parse reads; digits next to each other are one number, and a template
    // is written as its text: sin(30), ³√(8), (8)^(1/(2.5)), ^(3), log₂(8), (5) nCr (2)
    function unpiece(list) {
        var out = [];
        list.forEach(function (piece, n) {
            var b = piece.b, d, toks, next = list[n + 1], prev = list[n - 1],
                raised = !!next && (next.s === 'pow' || opPiece(next, /^[!%]$/));
            if (!piece.s) toks = piece.p;
            else if (piece.s === 'frac') { // ¾ after ÷ or nCr, or under a power, is one number: 6 ÷ (3/4), 5 nCr (2/3), (3/4)²
                toks = grouped(b[0]).concat([tok('÷', '/')], grouped(b[1]));
                if ((prev && opPiece(prev, /^(÷|mod|nCr|nPr|gcd|lcm|EE)$/)) || raised) toks = [tok('(')].concat(toks, [tok(')')]);
            }
            else if (piece.s === 'fn') toks = [{ t: 'fn', v: piece.k }].concat(enclosed(b[0]));
            else if (piece.s === 'root' && piece.k === '√') toks = [tok('√')].concat(enclosed(b[0]));
            else if (piece.s === 'root' && piece.k === '∛') toks = [{ t: 'sup', v: '3' }, tok('√')].concat(grouped(b[0]));
            else if (piece.s === 'root') {
                toks = (d = digitsOf(b[0])) !== null ? [{ t: 'sup', v: d }, tok('√')].concat(grouped(b[1])) :
                    grouped(b[1]).concat([tok('^'), tok('('), { t: 'num', v: '1' }, tok('÷', '/')], grouped(b[0]), [tok(')')]);
            } else if (piece.s === 'pow') { // a power of (1 ÷ 2) as typed: ^((1 ÷ 2)), as ^(1/2) reads as the root
                toks = grouped(b[0]);
                if (toks.length > 3 && toks[0].v === '(' && toks[1].t === 'num' && toks[1].v === '1' && toks[2].v === '÷') toks = bracketed([{ p: toks }]);
                toks = [tok('^')].concat(toks);
            }
            else if (piece.s === 'logb') {
                toks = (d = digitsOf(b[0])) !== null ? [{ t: 'fn', v: 'logy', b: d }].concat(enclosed(b[1])) :
                    enclosed(b[1]).concat([tok('logy', 'logᵧ')], enclosed(b[0]));
            } else if (piece.s === 'tpl') toks = grouped(b[0]).concat([piece.k === 'EE' ? tok('EE', 'ᴇ') : tok(piece.k)], grouped(b[1]));
            else toks = grouped(b[0]);
            // a power, ! or % after 5 nCr 2, a root or a logarithm is of all of it, as it is drawn: (5 nCr 2)²
            if (raised && /^(tpl|root|logb)$/.test(piece.s) && piece.k !== '√') toks = [tok('(')].concat(toks, [tok(')')]);
            // and a template that starts with a number after a number is times it: 1 ¾ is not 13/4
            if (piece.s && toks[0] && /^(num|const)$/.test(toks[0].t) && operand(out[out.length - 1])) toks = [tok('×')].concat(toks);
            // a number straight after a template is times it, ³√3 8 as 2π is: not one number with its last digits
            // and so is one after a number put in whole, Ans 5
            if ((piece.s ? piece.s !== 'box' : piece.p.length === 1 && piece.p[0].t === 'num' && !piece.p[0].d) &&
                next && !next.s && next.p.length === 1 && /^(num|const)$/.test(next.p[0].t)) toks = toks.concat([tok('×')]);
            toks.forEach(function (t) {
                var last = out[out.length - 1];
                if (t.d && last && last.d) last.v += t.v;
                else out.push(t.d ? { t: 'num', v: t.v, d: 1 } : t);
            });
        });
        return out;
    }

    // the text of tokens, as it would be pasted
    function tokText(toks) {
        return untag(toks.map(look).join('')).replace(/\s+/g, ' ').trim();
    }

    // tokens as a row: digits one by one, a function, a root, a power and a logarithm as
    // templates with their boxes. One whose bracket is not closed yet is marked open
    // a part of a fraction: the brackets round all of it go, as the line draws it
    function bare(row) {
        var depth = 0, k;
        if (row.length < 2 || !opPiece(row[0], /^\($/) || !opPiece(row[row.length - 1], /^\)$/)) return row;
        for (k = 0; k < row.length - 1; k++) {
            if (opPiece(row[k], /^\($/)) depth++;
            else if (opPiece(row[k], /^\)$/) && !--depth) return row;
        }
        return row.slice(1, -1);
    }

    function structure(toks, fractions) {
        var i = 0;

        function atom() { // a number or a constant alone, as under ³√8 or in 2^3
            var t = toks[i];
            if (!t || (t.t !== 'num' && t.t !== 'const')) return [];
            i++;
            return t.t === 'num' && !t.whole ? digitPieces(t.v) : [{ p: [t] }];
        }

        function supRow(v) {
            return v === 'x' ? [] : v.split('').map(function (c) {
                return c === '-' ? { p: [tok('-', '-')] } : { p: [{ t: 'num', v: c, d: 1 }] };
            });
        }

        // true if the ^ before i is followed by (1 ÷ x), all of the group: the text of a root
        // whose root is no whole number, as parse reads it back
        function rootGroup() {
            var k, depth = 0, u;
            if (!(toks[i] && toks[i].t === 'op' && toks[i].v === '(' && toks[i + 1] && toks[i + 1].t === 'num' &&
                toks[i + 1].v === '1' && toks[i + 2] && toks[i + 2].t === 'op' && toks[i + 2].v === '÷')) return false;
            for (k = i + 3; k < toks.length; k++) {
                u = toks[k];
                if (u.t !== 'op') continue;
                if (u.v === '(') depth++;
                else if (u.v === ')' && !depth--) return k > i + 3;
                else if (!depth && (/^(\+|×|÷)$/.test(u.v) || u.v === '-' && u.c !== '-')) return false;
            }
            return false;
        }

        function boxed(made) { // a template whose box runs to the ) that closes it
            var r = row(true);
            made.b.push(r.row);
            if (!r.closed) made.open = true;
            return made;
        }

        // the operand a power or a base takes after its sign: a number, or a function, a root or
        // a group whole, as in 10^log(1000)
        function operand() {
            var t = toks[i];
            if (!t) return [];
            if (t.t === 'num' || t.t === 'const') return atom();
            if (t.t === 'fn' || t.t === 'sup' || (t.t === 'op' && /^[√(]$/.test(t.v))) return bare(row(false, true).row);
            return [];
        }

        // close: the row ends at its ) as a box does; one: it ends after one operand
        function row(close, one) {
            var out = [], depth = 0, t, next, last, key, inner, fracs = [];

            function endFracs(d) { // what came after a ÷ is the bottom of its fraction, up to an operator or a bracket
                var f;
                while (fracs.length && fracs[fracs.length - 1].depth >= d) {
                    f = fracs.pop();
                    f.p.b[1] = bare(out.splice(f.start));
                }
            }

            while (i < toks.length) {
                t = toks[i++];
                next = toks[i];
                if (t.t === 'op' && t.v === ')') endFracs(depth); // the bracket a fraction is in ends it
                else if (t.t === 'op' && (/^(\+|×|÷)$/.test(t.v) || (t.v === '-' && t.c !== '-'))) endFracs(depth); // not nCr: it holds tighter
                if (t.t === 'op' && t.v === ')' && !depth && close) return { row: out, closed: true };
                if (fractions && t.t === 'op' && t.v === '÷') { // a division, drawn as a fraction
                    inner = { s: 'frac', b: [bare(out.splice(fracStart(out, out.length))), []] };
                    out.push(inner);
                    fracs.push({ p: inner, start: out.length, depth: depth });
                    continue;
                }
                if (t.t === 'num' && !t.whole) {
                    out.push.apply(out, digitPieces(t.v));
                } else if (t.t === 'fn' && t.v !== 'logy') {
                    key = t.v;
                    if (/^(sin|cos|tan)h?$/.test(key) && next && next.t === 'sup' && next.v === '-1') {
                        key += '-1';
                        next = toks[++i];
                    }
                    if (next && next.t === 'op' && next.v === '(') {
                        i++;
                        out.push(boxed({ s: 'fn', k: key, b: [] }));
                    } else {
                        out.push({ s: 'fn', k: key, b: [atom()] });
                    }
                } else if (t.t === 'fn') { // logᵧ, its base as written: log₅(8)
                    inner = { s: 'logb', b: [t.b ? digitPieces(String(t.b)) : []] };
                    if (next && next.t === 'op' && next.v === '(') {
                        i++;
                        out.push(boxed(inner));
                    } else {
                        inner.b.push(atom());
                        out.push(inner);
                    }
                } else if (t.t === 'op' && t.v === '√') {
                    last = out[out.length - 1];
                    inner = last && !last.s && last.p.length === 1 && last.p[0].t === 'sup' ? // ³√: the root before it
                        { s: 'root', k: 'x√y', b: [supRow(out.pop().p[0].v)] } : { s: 'root', k: '√', b: [] };
                    if (next && next.t === 'op' && next.v === '(') {
                        i++;
                        out.push(boxed(inner));
                    } else {
                        inner.b.push(atom());
                        out.push(inner);
                    }
                } else if (t.t === 'sup' && !(next && next.t === 'op' && next.v === '√')) {
                    out.push({ s: 'pow', b: [supRow(t.v)] }); // x², as a power to edit
                } else if (t.t === 'op' && t.v === '^') {
                    if (rootGroup()) { // 6^(1/58.35) is the root its text stands for, ⁵⁸·³⁵√6
                        i += 3;
                        inner = { s: 'root', k: 'x√y', b: [bare(row(true).row), bare(out.splice(operandStart(out, out.length)))] };
                        out.push(inner);
                    } else if (next && next.t === 'op' && next.v === '(') {
                        i++;
                        out.push(boxed({ s: 'pow', b: [] }));
                    } else {
                        out.push({ s: 'pow', b: [operand()], open: !next });
                    }
                } else if (t.t === 'op' && t.v === 'logy') { // 8 logᵧ 2.5: log₂.₅(8), its number before it
                    inner = { s: 'logb', b: [[], bare(out.splice(operandStart(out, out.length)))] };
                    if (next && next.t === 'op' && next.v === '(') {
                        i++;
                        inner.b[0] = row(true).row;
                    } else {
                        inner.b[0] = operand();
                    }
                    out.push(inner);
                } else {
                    if (t.t === 'op' && t.v === '(') depth++;
                    if (t.t === 'op' && t.v === ')') depth--;
                    // a fraction alone in brackets, (1/5), needs none drawn: but after ÷, or raised, they say which part
                    if (fractions && t.t === 'op' && t.v === ')' && out.length > 1 && out[out.length - 1].s === 'frac' &&
                        opPiece(out[out.length - 2], /^\($/) && !(out.length > 2 && opPiece(out[out.length - 3], /^÷$/)) &&
                        !(next && (next.t === 'sup' || (next.t === 'op' && /^[!%^]$/.test(next.v))))) {
                        out.splice(out.length - 2, 1);
                    } else {
                        out.push({ p: [t] });
                    }
                }
                // one operand taken: done, unless a root's ³ waits for its √
                if (one && !depth && out.length && !(t.t === 'sup' && toks[i] && toks[i].t === 'op' && toks[i].v === '√')) break;
            }
            endFracs(0);
            return { row: out, closed: false };
        }

        return row(false).row;
    }

    // the pieces of an expression node
    function piecesOf(node, fractions) {
        var table = [], s;
        marks = table;
        try {
            s = asPlain(function () { return show(node); });
        } finally {
            marks = null;
        }
        return structure(tokens(s, table) || [], fractions);
    }

    // the cursor at the end of what is still open in a row, as in tan(45 or ³√(8; the marks go
    function openCursor(e) {
        var row = e.list, p;
        e.path = [];
        while (row.length && (p = row[row.length - 1]).s && p.open) {
            e.path.push({ i: row.length - 1, k: p.b.length - 1 });
            row = p.b[p.b.length - 1];
        }
        e.at = row.length;
        (function clean(r) {
            r.forEach(function (q) {
                if (q.s) {
                    delete q.open;
                    q.b.forEach(clean);
                }
            });
        })(e.list);
    }

    // a saved edit with a path that still leads somewhere, and its place in that row
    function fixEdit(e) {
        var path = Array.isArray(e.path) ? pathOf(e.list, pathKey(e.path.filter(function (s) { return s && s.i >= 0; }))) : [];
        e.path = path || [];
        e.at = Math.max(0, Math.min(rowIn(e.list, e.path).length, e.at | 0));
    }

    // the cursor one place on: into a template's first box, on to its next box, out after it
    function stepRight(e) {
        var row = rowIn(e.list, e.path), p = row[e.at], up;
        if (e.at < row.length) {
            if (p.s) {
                e.path.push({ i: e.at, k: 0 });
                e.at = 0;
            } else {
                e.at++;
            }
            return true;
        }
        if (!e.path.length) return false;
        up = e.path.pop();
        p = rowIn(e.list, e.path)[up.i];
        if (up.k + 1 < p.b.length) {
            e.path.push({ i: up.i, k: up.k + 1 });
            e.at = 0;
        } else {
            e.at = up.i + 1;
        }
        return true;
    }

    // and back: into a template's last box, from the end
    function stepLeft(e) {
        var row = rowIn(e.list, e.path), p = row[e.at - 1], up;
        if (e.at > 0) {
            if (p.s) {
                e.path.push({ i: e.at - 1, k: p.b.length - 1 });
                e.at = p.b[p.b.length - 1].length;
            } else {
                e.at--;
            }
            return true;
        }
        if (!e.path.length) return false;
        up = e.path.pop();
        p = rowIn(e.list, e.path)[up.i];
        if (up.k > 0) {
            e.path.push({ i: up.i, k: up.k - 1 });
            e.at = p.b[up.k - 1].length;
        } else {
            e.at = up.i;
        }
        return true;
    }

    // where the number before the place at in a row starts: 25, π, sin(30), (2 + 3), with its
    // powers and marks, 4², 5!. at if there is none
    function operandStart(row, at) {
        var i = at, p, depth;
        while (i > 0 && (row[i - 1].s === 'pow' || opPiece(row[i - 1], /^[!%]$/))) i--;
        p = row[i - 1];
        if (!p) return at;
        if (digitPiece(p)) {
            while (i > 0 && digitPiece(row[i - 1])) i--;
            return i;
        }
        if (p.s) return i - 1;
        if (p.p.length === 1 && (p.p[0].t === 'const' || p.p[0].t === 'num')) return i - 1;
        if (opPiece(p, /^\)$/)) {
            for (depth = 0, i--; i >= 0; i--) {
                if (opPiece(row[i], /^\)$/)) depth++;
                else if (opPiece(row[i], /^\($/) && !--depth) return i;
            }
        }
        return at;
    }

    // where the number after the place j of a row ends: 4, -4, π, sin(30), (2 + 3), with its
    // powers and marks
    function operandEnd(row, j) {
        var p, depth;
        if (row[j] && opPiece(row[j], /^-$/) && !infixAt(row, j)) j++; // a sign, not the – of 5 – 3
        p = row[j];
        if (!p) return j;
        if (digitPiece(p)) {
            while (row[j] && digitPiece(row[j])) j++;
        } else if (opPiece(p, /^\($/)) {
            for (depth = 0; j < row.length; j++) {
                if (opPiece(row[j], /^\($/)) depth++;
                else if (opPiece(row[j], /^\)$/) && !--depth) {
                    j++;
                    break;
                }
            }
        } else if (p.s || (p.p.length === 1 && (p.p[0].t === 'const' || p.p[0].t === 'num'))) {
            j++;
        } else {
            return j;
        }
        while (row[j] && (row[j].s === 'pow' || opPiece(row[j], /^[!%]$/))) j++;
        return j;
    }

    // the operators that hold tighter than ÷, so a fraction takes their numbers whole: 5 nCr 2 ÷ 3
    // is (5 nCr 2) over 3, 3 ÷ 5 nCr 2 is 3 over (5 nCr 2)
    var TIGHT = /^(nCr|nPr|mod|gcd|lcm|EE|logy)$/;

    function fracStart(row, at) {
        var s = operandStart(row, at), t;
        while (s > 0 && opPiece(row[s - 1], TIGHT) && (t = operandStart(row, s - 1)) < s - 1) s = t;
        return s;
    }

    function fracEnd(row, j) {
        var e = operandEnd(row, j), f;
        while (row[e] && opPiece(row[e], TIGHT) && (f = operandEnd(row, e + 1)) > e + 1) e = f;
        return e;
    }

    // each division of a row and its boxes a fraction, the number before it on top and the one
    // after it below, as it reads: 2 ÷ 3 × 4 is ⅔ × 4. A ÷ the cursor was next to leaves it
    // by the part of the fraction it was at
    function toFracs(row) {
        var i, s, e, f, at;
        row.forEach(function (p) {
            if (p.s) p.b = p.b.map(toFracs);
        });
        for (i = 0; i < row.length; i++) {
            if (!opPiece(row[i], /^÷$/)) continue;
            s = fracStart(row, i);
            e = fracEnd(row, i + 1);
            f = { s: 'frac', b: [bare(row.slice(s, i)), bare(row.slice(i + 1, e))] };
            at = row[i].cur;
            if (at === 'before') {
                if (f.b[0].length) f.b[0][f.b[0].length - 1].cur = 'after';
                else f.curBox = 0;
            } else if (at === 'after') {
                if (f.b[1].length) f.b[1][0].cur = 'before';
                else f.curBox = 1;
            }
            f.b = f.b.map(toFracs); // a division in a part of it, as 6 ÷ (3 ÷ 4)
            row.splice(s, e - s, f);
            i = s;
        }
        return row;
    }

    // a row with a + or a – of its own, which a division before or after it would split: 5 + 1
    function summed(row) {
        var depth = 0;
        return row.some(function (p) {
            if (opPiece(p, /^\($/)) depth++;
            else if (opPiece(p, /^\)$/)) depth--;
            return !depth && opPiece(p, /^(\+|-)$/) && !(p.p[0].v === '-' && p.p[0].c === '-');
        });
    }

    // and back: each fraction a division, in brackets where the line needs them: (5 + 1) ÷ 2,
    // 6 ÷ (3 ÷ 4), (3 ÷ 4)²
    function fromFracs(row) {
        var out = [];
        row.forEach(function (p, n) {
            var next = row[n + 1], prev = out[out.length - 1], all, made, div;
            if (p.s) p.b = p.b.map(fromFracs);
            if (p.s !== 'frac') return out.push(p);
            all = (prev && opPiece(prev, /^÷$/)) || (next && (next.s === 'pow' || opPiece(next, /^[!%]$/)));
            div = { p: [tok('÷')] };
            made = [].concat(all ? [{ p: [tok('(')] }] : [], // the top in brackets only for a + or a –, the bottom for any operator
                summed(p.b[0]) ? [{ p: [tok('(')] }].concat(p.b[0], [{ p: [tok(')')] }]) : p.b[0], [div],
                compound(p.b[1]) ? [{ p: [tok('(')] }].concat(p.b[1], [{ p: [tok(')')] }]) : p.b[1],
                all ? [{ p: [tok(')')] }] : []);
            if (p.curBox === 0) div.cur = 'before';
            if (p.curBox === 1) div.cur = 'after';
            if (p.cur === 'before') made[0].cur = 'before';
            if (p.cur === 'after') made[made.length - 1].cur = 'after';
            out.push.apply(out, made);
        });
        return out;
    }

    // the first empty box of the line, from the left, or null
    function firstEmpty(list) {
        var found = null;
        (function look(row, path) {
            row.forEach(function (p, i) {
                if (found || !p.s) return;
                p.b.forEach(function (box, k) {
                    if (found) return;
                    if (!box.length) found = path.concat([{ i: i, k: k }]);
                    else look(box, path.concat([{ i: i, k: k }]));
                });
            });
        })(list, []);
        return found;
    }

    // a row holding more than one number, as 5 + 1, which brackets keep together next to another
    function compound(row) {
        var depth = 0;
        return row.some(function (p) {
            if (opPiece(p, /^\($/)) depth++;
            else if (opPiece(p, /^\)$/)) depth--;
            return !depth && !p.s && p.p.length === 1 && p.p[0].t === 'op' && /^(\+|-|×|÷|nCr|nPr|mod|gcd|lcm|EE|logy)$/.test(p.p[0].v) &&
                !(p.p[0].v === '-' && p.p[0].c === '-');
        });
    }

    // a calculation drawn as the editor draws it, the same templates whether it is edited or not
    function drawnNode(node, stacked) {
        return drawRow(piecesOf(node, stacked), [], null);
    }

    // the line as it is edited: each piece in a span a click finds (data-e: its row and place),
    // each box in one (data-r: its row). The box with the cursor is framed, dark; one it is in,
    // lighter; an empty one dotted. A function has its brackets around its box: tan(□), tan(3 + 6)
    function drawRow(row, path, e) {
        var here = !!e && pathKey(e.path) === pathKey(path), out = '', i;
        for (i = 0; i <= row.length; i++) {
            if (here && e.at === i) out += CARET;
            if (i < row.length) out += drawPiece(row[i], path, i, e);
        }
        return out;
    }

    function drawBox(p, path, i, k, e) {
        var sub = path.concat([{ i: i, k: k }]), key = pathKey(sub), here = !!e && pathKey(e.path) === key,
            inside = !!e && goesThrough(e.path, sub);
        if (!p.b[k].length) return '<span class="calc-fr-empty calc-box' + (here ? ' calc-focus' : '') + '" data-r="' + key + '"></span>';
        return '<span' + (inside ? ' class="calc-frame' + (here ? ' calc-focus' : '') + '"' : '') + ' data-r="' + key + '">' +
            drawRow(p.b[k], sub, e) + '</span>';
    }

    // a part of a fraction that needs brackets where it is written with a slash, in another fraction (style.css): (6 – 2)/(4 – 1)
    var SUM = ' class="calc-sum"';

    function drawPiece(p, path, i, e) {
        var body;
        function box(k) {
            return drawBox(p, path, i, k, e);
        }
        function open(k) { // in it, or empty: its box alone
            return !!e && goesThrough(e.path, path.concat([{ i: i, k: k }])) || !p.b[k].length;
        }
        function paren(k) { // a function's number, in its brackets: sin(□), sin(30)
            return '(' + box(k) + ')';
        }
        function kept(k) { // a number next to an operator: in brackets if it is more than one
            return !open(k) && compound(p.b[k]) ? '(' + box(k) + ')' : box(k);
        }
        if (!p.s) body = p.p.map(look).join('');
        else if (p.s === 'fn') body = (NAME[p.k] || p.k) + paren(0);
        else if (p.s === 'root') body = (p.k === 'x√y' ? '<sup>' + box(0) + '</sup>' : p.k === '∛' ? '<sup>3</sup>' : '') + '<span class="calc-root">' + box(p.b.length - 1) + '</span>';
        else if (p.s === 'pow') body = '<sup>' + box(0) + '</sup>';
        else if (p.s === 'logb') body = 'log<sub>' + box(0) + '</sub>' + paren(1);
        else if (p.s === 'tpl') body = kept(0) + (p.k === 'EE' ? 'ᴇ' : ' ' + p.k + ' ') + kept(1);
        else if (p.s === 'frac') body = '<span class="calc-fr"><span' + (summed(p.b[0]) ? SUM : '') + '>' + box(0) + '</span><span' + (compound(p.b[1]) ? SUM : '') + '>' + box(1) + '</span></span>';
        else body = kept(0);
        return '<span data-e="' + pathKey(path) + '|' + i + '">' + body + '</span>';
    }

    // the piece a key writes at the cursor; null for a key that writes nothing. The keys of a
    // template, sin, √, x², 1/x, eˣ, are made by insert before it
    function written(key, e) {
        var p;
        function op(v, c) {
            return { t: 'op', v: v, c: c || v };
        }
        if (/^[\d.]$/.test(key)) p = [{ t: 'num', v: key, d: 1 }];
        else if (key === '–' || key === '+/–') p = [op('-', key === '–' ? '–' : '-')];
        else if (/^([+×÷()%]|EE|nCr|nPr|mod|gcd|lcm)$/.test(key)) p = [op(key)];
        else if (key === 'x!') p = [op('!')];
        else if (key === 'π' || key === 'e') p = [{ t: 'const', v: key }];
        else if (VARKEY.test(key)) p = [{ t: 'const', v: key.charAt(1) }];
        else if (key === 'Ans' || key === 'mr' || key === 'Rand') {
            p = [{ t: 'num', v: String(key === 'Ans' ? e.ans : key === 'mr' ? e.memory : Math.random()), whole: true }];
        } else return null;
        return { p: p };
    }

    // ---------- number format ---------- //

    // a computed number in Fix, Sci or Eng notation with f.places digits after
    // the point, rounded as the number reads (1.005 is 1.01); null for the
    // usual notation, and 0 for zero in Sci and Eng. Fix shows numbers from 1e16 in Sci, as the usual one does.
    // Places 'auto' gives as many digits as the number needs, up to 13 as the usual notation: Fix is then the usual one
    function format(x, f) {
        var auto = f && f.places === 'auto', places = Math.max(0, Math.min(9, (f && f.places) | 0)), o, s;
        if (!f || !/^(fix|sci|eng)$/.test(f.notation) || !isFinite(x) || auto && f.notation === 'fix') return null;
        if (x === 0 && f.notation !== 'fix') return '0'; // no 0.000e+0; Fix keeps its places: 0.00
        o = auto ? { useGrouping: false, maximumSignificantDigits: 13 } :
            { useGrouping: false, minimumFractionDigits: places, maximumFractionDigits: places };
        if (f.notation !== 'fix' || Math.abs(x) >= 1e16) o.notation = f.notation === 'eng' ? 'engineering' : 'scientific';
        s = new Intl.NumberFormat('en-US', o).format(x);
        return s.replace(/^-(?=[0.]*(E|$))/, '').replace(/E(-?)/, function (m, sign) { // no -0.00; 1.5e+3 as before
            return 'e' + (sign || '+');
        });
    }

    // true for a way to write numbers whose decimal mark is a comma: 'dot', 1.234,5, and 'spacecomma', 1 234,5
    function comma(how) {
        return how === 'dot' || how === 'spacecomma';
    }

    // each number in a line with sep between its thousands, none for '', and point as its decimal mark
    function numerals(s, sep, point) {
        return s.replace(/(?<![\d.])(\d+)(\.\d*)?/g, function (all, whole, rest) {
            return (sep && whole.length > 3 ? whole.replace(/\B(?=(\d{3})+$)/g, sep) : whole) + (rest ? point + rest.slice(1) : '');
        });
    }

    // commas between the thousands of each number in a line: 1,234,567.891; with
    // how 'space', thin spaces: 1 234 567.891. With 'dot' and 'spacecomma' the
    // decimal mark is a comma: 1.234.567,891 and 1 234 567,891
    function group(s, how) {
        var sep = how === 'dot' ? '.' : how === 'space' || how === 'spacecomma' ? '\u2009' : ',', point = comma(how) ? ',' : '.';
        // a number of the drawn line is a digit to a piece: each third one from its decimal mark has
        // the mark of the thousands before it, in the piece itself, so a click still finds the pieces
        s = s.replace(/(?:<span data-e="[^"]*">[\d.]<\/span>)+/g, function (run) {
            var parts = run.match(/<span data-e="[^"]*">[\d.]<\/span>/g),
                chars = parts.map(function (p) { return p.charAt(p.length - 8); }),
                whole = chars.indexOf('.') < 0 ? chars.length : chars.indexOf('.');
            return parts.map(function (p, k) {
                var c = chars[k] === '.' ? point : (k && k < whole && !((whole - k) % 3) ? sep : '') + chars[k];
                return p.slice(0, p.length - 8) + c + '</span>';
            }).join('');
        });
        return numerals(s, sep, point);
    }

    // the decimal mark alone, as how writes it: where the thousands are not apart,
    // in an equation with the cursor in it, a key of it at a time, and in what is copied
    function decimal(s, how) {
        if (!comma(how)) return s;
        if (s === '.') return ',';
        return numerals(s.replace(/(<span data-e="[^"]*">)\.(<\/span>)/g, '$1,$2'), '', ','); // the point of a drawn line is a piece of its own
    }

    // a number in degrees, minutes and seconds, the seconds to two places:
    // 36.86989764584 is 36°52′11.63″, and 59.999″ is the next minute. Null for
    // a number too large to show so
    function dms(x) {
        var cs, m;
        if (!isFinite(x) || Math.abs(x) >= 1e9) return null;
        cs = Math.round(Math.abs(x) * 360000); // in hundredths of a second
        m = Math.floor(cs % 360000 / 6000);
        return (x < 0 && cs ? '-' : '') + Math.floor(cs / 360000) + '°' + m + '′' + cs % 6000 / 100 + '″';
    }

    // a number as a fraction [top, bottom] with at most 10 digits in all, found
    // from its continued fraction; null for a whole number or a number that
    // no such fraction is (π, √2). Within rounding error: 1 ÷ 3 is 1/3
    function shownFraction(x) {
        var a = Math.abs(x), y = a, h = 1, h0 = 0, k = 0, k0 = 1, f, t, i;
        if (!isFinite(x) || Math.floor(x) === x) return null;
        for (i = 0; i < 64; i++) {
            f = Math.floor(y);
            t = f * h + h0;
            h0 = h;
            h = t;
            t = f * k + k0;
            k0 = k;
            k = t;
            if (String(h).length + String(k).length > 10) return null;
            if (Math.abs(h / k - a) <= a * 1e-15) return k > 1 ? [x < 0 ? -h : h, k] : null;
            if (y === f) return null;
            y = 1 / (y - f);
        }
        return null;
    }

    // ---------- statistics ---------- //

    // the numbers of a list as typed or pasted, a column of a spreadsheet as
    // well: apart by spaces, new lines, tabs, commas or semicolons. In a list
    // with semicolons a comma is the decimal mark (1,5; 2,5), and so it is
    // wherever it is the one in use (comma): 1.234,5 is then one number. A thin or
    // a no-break space before three digits is of the number, as a page or the display writes 1 234.
    // by: what alone is between two numbers, with new lines and tabs, in place of all that:
    // 'line', 'tab', 'space', 'comma', 'semi', 'pipe' or 'colon'. Each part is then read as a pasted number is, so
    // 1 234,5, 1,234.5 and $1,200 are one number each.
    // bad: the parts that are no numbers
    function numbers(text, comma, by) {
        var s = String(text), semi = comma || s.indexOf(';') > -1, values = [], bad = [],
            only = { line: /[\t\r\n]+/, tab: /[\t\r\n]+/, space: /[ \t\r\n]+/, comma: /[,\t\r\n]+/, semi: /[;\t\r\n]+/,
                pipe: /[|\t\r\n]+/, colon: /[:\t\r\n]+/ }[by];
        if (!only) s = s.replace(/(\d)[\u00A0\u2009\u202F](?=\d{3}(?!\d))/g, '$1');
        s.split(only || (semi ? /[\s;]+/ : /[\s,]+/)).forEach(function (part) {
            var t = part.trim().replace(/^[−–]/, '-');
            if (!t) return;
            if (only) t = separators(money(t).trim(), comma).replace(/^-\s+/, '-');
            else if (comma) t = separators(t, true);
            else if (semi) t = t.replace(',', '.');
            if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) && isFinite(+t)) values.push(+t);
            else bad.push(part.trim());
        });
        return { values: values, bad: bad };
    }

    // the median of numbers in order; NaN of none
    function medianOf(sorted) {
        var n = sorted.length, mid = n >> 1;
        return !n ? NaN : n % 2 ? sorted[mid] : arith('÷', arith('+', sorted[mid - 1], sorted[mid]), 2);
    }

    // the number that comes most often, of numbers in order; NaN where none comes twice, or
    // where two or more come most often
    function modeOf(sorted) {
        var best = NaN, most = 1, tie = false, run = 1, i;
        for (i = 1; i <= sorted.length; i++) {
            if (i < sorted.length && sorted[i] === sorted[i - 1]) {
                run++;
                continue;
            }
            if (run > most) {
                most = run;
                best = sorted[i - 1];
                tie = false;
            } else if (run === most && most > 1) {
                tie = true;
            }
            run = 1;
        }
        return tie ? NaN : best;
    }

    // n, the sum, the sum of the squares, the mean, the standard deviation of
    // the list as the whole population (σ) and as a sample of one (s, NaN for
    // a single number) and the variance of a sample, s²; min, the quartiles,
    // the median, max, the range, the interquartile range and the mode. The
    // quartiles are as a TI-84 and most school books find them: the medians of the
    // half below the median and the half above it, the median itself in neither.
    // values: the numbers in order. The sums and the mean are worked
    // out exactly, as + – × ÷ are: the mean of 0.1, 0.2 and 0.3 is 0.2
    function stats(text, comma, by) {
        var read = numbers(text, comma, by), xs = read.values, n = xs.length, r = { n: n, bad: read.bad },
            sum = 0, squares = 0, spread = 0, sorted;
        if (!n) return r;
        xs.forEach(function (x) {
            sum = arith('+', sum, x);
            squares = arith('+', squares, arith('×', x, x));
        });
        r.sum = sum;
        r.squares = squares;
        r.mean = arith('÷', sum, n);
        xs.forEach(function (x) {
            var d = arith('–', x, r.mean);
            spread = arith('+', spread, arith('×', d, d));
        });
        r.sdp = tidy(Math.sqrt(arith('÷', spread, n)));
        r.sds = n > 1 ? tidy(Math.sqrt(arith('÷', spread, n - 1))) : NaN;
        r.vars = n > 1 ? tidy(arith('÷', spread, n - 1)) : NaN;
        sorted = xs.slice().sort(function (a, b) { return a - b; });
        r.values = sorted;
        r.min = sorted[0];
        r.max = sorted[n - 1];
        r.median = medianOf(sorted);
        r.q1 = medianOf(sorted.slice(0, n >> 1));
        r.q3 = medianOf(sorted.slice(n - (n >> 1)));
        r.iqr = n > 1 ? arith('–', r.q3, r.q1) : NaN;
        r.range = arith('–', r.max, r.min);
        r.mode = modeOf(sorted);
        return r;
    }

    // Pairs of numbers, x and y on each line, as two columns of a spreadsheet are pasted:
    // n; the sums of x, y, x², y² and xy; the means; the standard deviations of each, as a
    // sample (sx, sy) and as the whole population (σx, σy); the covariance of a sample; and the
    // line of best fit by least squares, y = a + bx, with its correlation r and r². by: what
    // is between x and y, as for a list, new lines being between the pairs whatever it is.
    // xs and ys: the pairs read. bad: the lines that are no pair
    function pairs(text, comma, by) {
        var xs = [], ys = [], bad = [], r = { n: 0, bad: bad, xs: xs, ys: ys }, n, dxx = 0, dyy = 0, dxy = 0;
        String(text).split(/\r\n|\r|\n/).forEach(function (line) {
            var read;
            if (!line.trim()) return;
            read = numbers(line, comma, by === 'line' ? 'auto' : by);
            if (read.values.length === 2 && !read.bad.length) {
                xs.push(read.values[0]);
                ys.push(read.values[1]);
            } else {
                bad.push(line.trim());
            }
        });
        n = r.n = xs.length;
        if (!n) return r;
        r.sumx = r.sumy = r.sumx2 = r.sumy2 = r.sumxy = 0;
        xs.forEach(function (x, i) {
            var y = ys[i];
            r.sumx = arith('+', r.sumx, x);
            r.sumy = arith('+', r.sumy, y);
            r.sumx2 = arith('+', r.sumx2, arith('×', x, x));
            r.sumy2 = arith('+', r.sumy2, arith('×', y, y));
            r.sumxy = arith('+', r.sumxy, arith('×', x, y));
        });
        r.xmean = arith('÷', r.sumx, n);
        r.ymean = arith('÷', r.sumy, n);
        xs.forEach(function (x, i) {
            var dx = arith('–', x, r.xmean), dy = arith('–', ys[i], r.ymean);
            dxx = arith('+', dxx, arith('×', dx, dx));
            dyy = arith('+', dyy, arith('×', dy, dy));
            dxy = arith('+', dxy, arith('×', dx, dy));
        });
        r.sdpx = tidy(Math.sqrt(arith('÷', dxx, n)));
        r.sdpy = tidy(Math.sqrt(arith('÷', dyy, n)));
        r.sx = n > 1 ? tidy(Math.sqrt(arith('÷', dxx, n - 1))) : NaN;
        r.sy = n > 1 ? tidy(Math.sqrt(arith('÷', dyy, n - 1))) : NaN;
        r.cov = n > 1 ? tidy(arith('÷', dxy, n - 1)) : NaN;
        r.b = dxx ? tidy(arith('÷', dxy, dxx)) : NaN; // no line where every x is the same
        r.a = isFinite(r.b) ? tidy(arith('–', r.ymean, arith('×', r.b, r.xmean))) : NaN;
        r.r = dxx && dyy ? tidy(Math.max(-1, Math.min(1, dxy / Math.sqrt(dxx * dyy)))) : NaN;
        r.r2 = tidy(r.r * r.r);
        return r;
    }

    // ---------- engine ---------- //

    LETTERS.split('').forEach(function (k) { stored[k] = 0; }); // each 0 until a value is stored, as on a TI or a Casio

    // the letters of A to J an expression has, in the order they come: A + 2B is A, B
    function lettersIn(n, out) {
        out = out || [];
        if (!n || typeof n !== 'object') return out;
        if (n.t === 'const' && VAR.test(n.name) && out.indexOf(n.name) < 0) out.push(n.name);
        lettersIn(n.arg, out);
        lettersIn(n.l, out);
        lettersIn(n.r, out);
        return out;
    }

    // what each letter of an expression holds now, for the history: { A: 5, B: 2 }; null for none
    function lettersNow(n) {
        var used = lettersIn(n);
        return used.length ? used.reduce(function (o, k) { o[k] = stored[k]; return o; }, {}) : null;
    }

    function Engine() {
        this.vars = stored; // the letters A to J, by name
        this.memory = 0;
        this.ans = 0; // the last result, for the Ans key
        this.past = []; // finished calculations, oldest first: { node, value, frac: 1 if done in fraction mode, dms: 1 in °′″, drawn: 1 if only drawn with its fractions }
        this.fraction = false; // fraction mode is on: set by the display, kept with each calculation in the history
        this.dms = false; // results are shown in degrees, minutes and seconds: the same
        this.fnFirst = true; // function keys go before their number, tan 45; off only while pasted text is typed in
        this.comma = false; // the decimal mark shown is a comma, so a pasted 1.234 is 1234: the same
        this.reset();
    }

    Engine.prototype.reset = function () {
        this.levels = [newLevel()]; // one per open bracket
        this.value = '0'; // what the display shows
        this.entry = 'fresh'; // fresh: waiting for an operand, typing: number being typed, result: computed value
        this.node = null; // expression of the value, null for a plain number
        this.done = null; // finished expression after '='
        this.to = ''; // the letter its result was stored in, 5 + 3 → A: shown in place of its =
        this.error = false;
        this.failed = ''; // equation that produced the error
        this.history = []; // earlier states of the calculation in progress, for DEL
        this.edit = null; // while the cursor is inside the equation: { list: pieces, at: cursor }
        this.failedEdit = null; // the pieces of the equation that failed, to edit it
        this.drawn = false; // this line's divisions are drawn as fractions out of fraction mode too, as a formula put in is; its result a decimal
    };

    // the line has its divisions drawn as fractions: in fraction mode, or of its own
    Engine.prototype.stacks = function () {
        return this.fraction || this.drawn;
    };

    Engine.prototype.snapshot = function () {
        return JSON.stringify({
            levels: this.levels, value: this.value, entry: this.entry, node: this.node,
            done: this.done, to: this.to, error: this.error, failed: this.failed, edit: this.edit, failedEdit: this.failedEdit, drawn: this.drawn
        });
    };

    Engine.prototype.restore = function (snap) {
        var s = JSON.parse(snap);
        if (!s || !Array.isArray(s.levels) || !s.levels.length || typeof s.value !== 'string' ||
            !s.levels.every(function (lvl) { return lvl && Array.isArray(lvl.stack) && (!lvl.fn || leads(lvl.fn, 'fresh')); })) {
            throw new Error('bad calculator state');
        }
        this.levels = s.levels;
        this.value = s.value;
        this.entry = s.entry;
        this.node = s.node;
        this.done = s.done;
        this.to = s.done && typeof s.to === 'string' && VAR.test(s.to) ? s.to : '';
        this.error = s.error;
        this.failed = s.failed;
        this.edit = s.edit && Array.isArray(s.edit.list) && s.edit.list.length ? s.edit : null;
        if (this.edit) fixEdit(this.edit);
        this.failedEdit = Array.isArray(s.failedEdit) ? s.failedEdit : null;
        this.drawn = s.drawn === true;
    };

    Engine.prototype.save = function () {
        return { state: this.snapshot(), history: this.history.slice(), past: this.past.slice(), ans: this.ans, vars: this.letters() };
    };

    Engine.prototype.load = function (data) {
        this.ans = isFinite(data.ans) ? +data.ans : 0;
        if (data.vars && typeof data.vars === 'object') {
            LETTERS.split('').forEach(function (k) { stored[k] = isFinite(data.vars[k]) ? +data.vars[k] : 0; });
        }
        this.past = [];
        (Array.isArray(data.past) ? data.past : []).forEach(function (p) {
            if (!p || typeof p.value !== 'string' || !isFinite(+p.value)) return;
            try {
                show(p.node); // an unreadable equation is left out
                typable(p.node);
            } catch (err) {
                return;
            }
            this.past.push(p);
        }, this);
        this.trimPast();
        this.restore(data.state);
        this.history = [];
        (data.history || []).forEach(this.remember, this);
    };

    Engine.prototype.remember = function (snap) {
        var chars = snap.length, i;
        this.history.push(snap);
        for (i = this.history.length - 1; i > 0 && chars + this.history[i - 1].length <= MAX_DEL_CHARS; i--) {
            chars += this.history[i - 1].length;
        }
        this.history.splice(0, Math.max(chars > MAX_DEL_CHARS ? i + 1 : i, this.history.length - MAX_DEL));
    };

    // keeps the newest calculations, within MAX_PAST and MAX_PAST_CHARS
    Engine.prototype.trimPast = function () {
        var chars = 0, i;
        for (i = this.past.length - 1; i >= 0 && (chars += JSON.stringify(this.past[i]).length) <= MAX_PAST_CHARS; i--);
        this.past.splice(0, Math.max(i + 1, this.past.length - MAX_PAST));
    };

    // after '=': the result becomes Ans, and the calculation goes into the history
    Engine.prototype.keep = function () {
        var last = this.past[this.past.length - 1], entry;
        this.ans = +this.value;
        if (this.done.t === 'num') return; // "9 =" is not worth keeping
        entry = this.pastEntry();
        if (last && JSON.stringify(last) === JSON.stringify(entry)) return; // the same one again
        this.past.push(entry);
        this.trimPast();
    };

    // the finished calculation as the history keeps it, with the values its letters had
    Engine.prototype.pastEntry = function () {
        var entry = { node: this.done, value: this.value }, vars = lettersNow(this.done);
        if (this.fraction) entry.frac = 1; // shown as it was: fractions, or decimals
        else if (this.drawn && /"op":"÷"/.test(JSON.stringify(this.done))) entry.drawn = 1; // or its line alone with fractions
        if (this.dms) entry.dms = 1; // or degrees, minutes and seconds
        if (vars) entry.vars = vars;
        return entry;
    };

    // STO→: the line worked out as = does, its result kept in the letter, as 5 + 3 → A of a TI;
    // a result shown is kept as it is. The history's line of it says → A in place of its =.
    // False if nothing was stored: the line cannot be worked out, or a box is still empty
    Engine.prototype.store = function (letter, deg) {
        var last, entry;
        if (!VAR.test(letter) || this.error) return false;
        if (!this.done) {
            this.press('=', deg);
            if (this.error || !this.done) return false;
        }
        last = this.past[this.past.length - 1];
        entry = this.pastEntry(); // the letters as they were before
        entry.to = letter;
        if (last && JSON.stringify(last.node) === JSON.stringify(entry.node) && last.value === entry.value) {
            // the letters it was worked out with, not as they are now: A + 1 → A, then → B, is of the A before
            if (last.vars) entry.vars = last.vars;
            else delete entry.vars;
            if (!last.to) this.past.pop(); // the line just worked out, now with its letter
        }
        last = this.past[this.past.length - 1];
        if (!(last && JSON.stringify(last) === JSON.stringify(entry))) this.past.push(entry);
        this.trimPast();
        stored[letter] = +this.value;
        this.ans = +this.value;
        this.to = letter;
        return true;
    };

    // a number put in a letter, as typed in the list of them; false if it is no number
    Engine.prototype.setLetter = function (letter, n) {
        if (!VAR.test(letter) || n === '' || n === null || !isFinite(n)) return false;
        stored[letter] = +n;
        return true;
    };

    // the values of A to J, { A: 0, B: 5 … }; clear: all back to 0
    Engine.prototype.letters = function (clear) {
        if (clear) LETTERS.split('').forEach(function (k) { stored[k] = 0; });
        return LETTERS.split('').reduce(function (o, k) { o[k] = stored[k]; return o; }, {});
    };

    // a calculation in the history, for showing: the equation as text with
    // <sup>/<sub> tags (stacked: its divisions drawn as fractions), as plain
    // text, the result, and the units its angles were in ('Deg', 'Grad', 'Rad',
    // 'Deg Rad' … or '')
    Engine.prototype.pastLine = function (i, stacked) {
        var p = this.past[i];
        return {
            line: drawnNode(p.node, stacked) + (p.to ? ' → ' + p.to : ' ='),
            text: asPlain(function () { return show(p.node); }) + (p.to ? ' → ' + p.to : ' ='),
            result: short(p.value),
            // what its letters held as it was worked out: A = 5, B = 2
            letters: p.vars ? Object.keys(p.vars).map(function (k) { return k + ' = ' + short(String(p.vars[k])); }).join(', ') : '',
            unit: Object.keys(units(p.node)).sort().join(' ')
        };
    };

    // enters a calculation from the history again, without its '=', so it can
    // be changed or finished. It replaces the one in progress; false if it cannot.
    // Each function of an angle is worked out in the unit it was before
    Engine.prototype.recall = function (i, deg) {
        var p = this.past[i], snap = this.snapshot(), hist = this.history.slice();
        if (!p) return false;
        this.reset();
        this.drawn = !!p.drawn;
        if (this.type(typable(p.node), deg) && !this.error) return true;
        this.restore(snap);
        this.history = hist;
        return false;
    };

    // the equation line of a saved state, null if it cannot be read
    function lineOf(snap) {
        var e = Object.create(Engine.prototype);
        try {
            e.restore(snap);
        } catch (err) {
            return null;
        }
        return e.equation();
    }

    // true if the saved state has everything that waits in pre, plus an operand
    // on top: the same outer brackets and the same pending operations
    function continues(snap, pre) {
        var last = pre.levels.length - 1, s, d, mine, theirs;
        try {
            s = JSON.parse(snap);
        } catch (err) {
            return true; // unreadable: nothing DEL could return to
        }
        if (!s || !s.levels || s.levels.length <= last) return false;
        for (d = 0; d <= last; d++) {
            mine = pre.levels[d].stack;
            theirs = s.levels[d].stack || [];
            if (d < last ? theirs.length !== mine.length : theirs.length < mine.length) return false;
            if (JSON.stringify(theirs.slice(0, mine.length)) !== JSON.stringify(mine)) return false;
        }
        return true;
    }

    // true for π, e or a letter, as entered, or with its sign: -A
    function symbol(n) {
        return !!n && (n.t === 'const' || (n.t === 'neg' && !!n.arg && n.arg.t === 'const'));
    }

    // true if the key starts a new operand in place of the displayed one
    function drops(key, entry, done, node) {
        if (/^[\d.]$/.test(key)) return entry === 'result' && !(symbol(node) && !done); // after π or a letter it is times it
        if (VARKEY.test(key) || key === 'π' || key === 'e') return !!done; // after a number it is times it
        if (/^(Rand|mr|Ans|C|paste)$/.test(key)) return entry !== 'fresh';
        return key === '(' && !!done;
    }

    // records the state before an accepted key, so DEL can take the key back.
    // Only the calculation in progress is kept: a result or an error ends it,
    // and an operand that was replaced or cleared is forgotten for good
    Engine.prototype.track = function (snap, key) {
        var pre, dropped, line, i, st;
        if (this.done || this.error) {
            this.history = [];
            return;
        }
        pre = JSON.parse(snap);
        if (RANK[key] && pre.entry === 'fresh' && pre.levels[pre.levels.length - 1].stack.length) {
            return; // an operator typed again replaces the old one
        }
        dropped = drops(key, pre.entry, pre.done, pre.node);
        if (dropped) {
            st = pre.levels[pre.levels.length - 1].stack;
            pre.value = st.length ? String(st[st.length - 1].val) : '0'; // as right after the operator
            pre.entry = 'fresh';
            pre.node = null;
        }
        pre.done = null;
        pre.error = false;
        pre.failed = '';
        pre.failedEdit = null;
        snap = JSON.stringify(pre);
        if (dropped) { // forgets how the dropped operand was built
            line = lineOf(snap);
            for (i = this.history.length - 1; i >= 0 && lineOf(this.history[i]) !== line; i--);
            if (i >= 0) {
                this.history.length = i + 1;
                return;
            }
            // no earlier state looks like this one, as after 5 ( 2 ) where '(' also
            // multiplied: only the steps inside the operand go, the ones before stay
            while (this.history.length && continues(this.history[this.history.length - 1], pre)) {
                this.history.pop();
            }
        }
        this.remember(snap);
    };

    // takes back the last key of the calculation in progress: a digit, an
    // operator, a function or a bracket. Never returns to an earlier calculation
    Engine.prototype.del = function () {
        var line = this.equation(), snap, old, e = this.edit;
        if (e) return this.delEdit();
        while (this.history.length) {
            snap = this.history.pop();
            old = lineOf(snap);
            if (old !== null && old !== line) { // skips states that look the same
                this.restore(snap);
                if (!this.edit && !this.tree()) this.drawn = false; // all of it taken back: the next line is drawn as the mode is
                return true;
            }
        }
        if (this.entry !== 'typing') return false;
        this.value = this.value.slice(0, -1); // nothing remembered: still removes the last digit
        if (!/\d/.test(this.value)) {
            this.value = '0';
            this.entry = 'fresh';
            if (!this.tree()) this.drawn = false;
        }
        return true;
    };

    // the displayed value as an operand
    Engine.prototype.operand = function () {
        return { val: +this.value, node: this.node || num(this.value, this.entry === 'typing') };
    };

    // the displayed value as the operand of a function or a higher operator.
    // A share like the 20 of 200 + 10% reads as 10% only right after + or –,
    // so anywhere else the line shows the number itself: 200 + 20 × 3 = 260
    Engine.prototype.part = function () {
        var arg = this.operand();
        if (arg.node.share) arg.node = num(this.value);
        return arg;
    };

    Engine.prototype.operator = function (key) {
        var lvl = this.levels[this.levels.length - 1], st = lvl.stack,
            arg = RANK[key] > 1 ? this.part() : this.operand();
        if (!st.length) { // first operand of this level
            lvl.rep = { op: key, val: null };
        } else if (this.entry === 'fresh') { // operator typed again: take the old one back
            arg = st.pop();
        }
        lvl.rep.op = key;
        if (st.length) {
            reduce(st, key, arg.val, arg.node);
        } else {
            st.push({ val: arg.val, op: key, node: arg.node });
        }
        this.value = String(st[st.length - 1].val);
        this.entry = 'fresh';
        this.node = null;
        this.done = null;
    };

    // Enter while the line is edited, or a function is open in it: everything closes at once,
    // so the line shows what will be worked out, tan(45). Another Enter, or =, works it out
    Engine.prototype.enter = function (deg) {
        var snap = this.snapshot();
        if (this.edit) return this.enterEdit();
        if (!this.opened()) return false;
        while (this.levels.length > 1) {
            if (!this.apply(')', deg)) return this.restore(snap), false;
        }
        if (!isFinite(+this.value)) this.fail();
        this.track(snap, '(');
        return true;
    };

    // true while a function or template is open anywhere in the line, a bracket inside it or
    // not: Enter closes one at a time, and works the line out only once none is
    Engine.prototype.opened = function () {
        return !this.edit && !this.done && !this.error && this.levels.some(function (l) { return !!l.fn; });
    };

    Engine.prototype.equals = function (deg) {
        var lvl = this.levels[0], top, d;
        if (this.done && lvl.rep && lvl.rep.val !== null) { // repeating '='
            top = {
                val: binary(lvl.rep.op, +this.value, lvl.rep.val),
                node: { t: 'bin', op: lvl.rep.op, l: num(this.value), r: num(lvl.rep.val) }
            };
            if (top.val === +this.value) return false; // it changes nothing, 0 × 0 again: not done, nor kept again
        } else {
            top = this.operand();
            for (d = this.levels.length - 1; d >= 0; d--) { // closes all open brackets
                lvl = this.levels[d];
                if (lvl.rep && lvl.rep.val === null) lvl.rep.val = top.val;
                if (lvl.stack.length) {
                    top = reduce(lvl.stack, '=', top.val, top.node);
                    lvl.stack = [];
                }
                if (d && lvl.fn) {
                    top = closed(lvl, top, deg, this.levels[d - 1].stack);
                    if (!isFinite(top.val)) top.val = NaN; // an error, as the key itself would give
                } else if (d) {
                    top = { val: top.val, node: { t: 'group', arg: top.node, auto: 1 } }; // closed by '='
                }
            }
            this.levels.length = 1;
        }
        this.value = String(top.val);
        this.entry = 'result';
        this.node = null;
        this.done = top.node;
    };

    // returns false if the key is not accepted in the current state
    Engine.prototype.apply = function (key, deg) {
        var lvl = this.levels[this.levels.length - 1], st = lvl.stack, cur, arg, top,
            first = this.fnFirst && leads(key, this.entry);

        this.error = false;
        this.failed = '';

        // a function waiting for its number, as after tan: – starts a negative number; the
        // keys that would take the number shown before the function wait for one of its own
        if (lvl.fn && this.entry === 'fresh' && !st.length) {
            if (key === '–') key = '+/–';
            else if (RANK[key] !== undefined || ((key === '%' || UNARY[key]) && !first)) return false;
        }

        // × or ÷ with no number before it takes the last result: × 2 after 5 = is 5 × 2. With
        // none yet it waits for a number rather than take the 0 shown; + and – still take it,
        // as 0 + 4, – starting a negative number. % waits for its number as x² does
        if (this.entry === 'fresh' && !st.length && RANK[key] && key !== '+' && key !== '–') {
            if (!this.past.length) return false;
            this.value = String(this.ans);
            this.entry = 'result';
            this.node = null;
        }
        if (key === '%' && this.entry === 'fresh' && !first) return false;

        if (/^[\d.]$/.test(key)) {
            // a digit after π, e or a letter is times it, π2 and A9 as 2π and 9A are; after = it starts anew
            if (this.entry === 'result' && !this.done && symbol(this.node)) {
                this.operator('×');
                if (!isFinite(+this.value)) return true; // what it worked out, 0 ÷ 0 ×, is an error
            }
            cur = this.entry === 'typing' ? this.value : '0';
            // 15 digits in all; a point after the 15th is ignored too, as no digit could follow it
            if (key === '.' && cur.indexOf('.') > -1 || cur.replace(/\D/g, '').length >= 15) return false;
            this.value = (cur + key).replace(/^(-?)0(\d)$/, '$1$2');
            this.entry = 'typing';
            this.node = null;
            this.done = null;
        } else if (key === '+/–') {
            if (this.entry === 'fresh') { // starts a negative number
                this.value = '-0';
                this.entry = 'typing';
            } else if (this.entry === 'typing') {
                this.value = /^-/.test(this.value) ? this.value.substr(1) : '-' + this.value;
            } else {
                this.value = String(-this.value);
                cur = this.node;
                if (cur) this.node = cur.t === 'neg' ? cur.arg : { t: 'neg', arg: cur };
                if (cur && cur.share) this.node.share = true; // -(10%) is still a share
            }
            this.done = null;
        } else if (RANK[key]) {
            this.operator(key);
        } else if (key === '%' && !first) {
            top = percent(this.part(), st[st.length - 1]);
            this.value = String(top.val);
            this.entry = 'result';
            this.node = top.node;
            this.done = null;
        } else if (UNARY[key] && !first) {
            top = applied(key, this.part(), deg);
            this.value = String(top.val);
            this.entry = 'result';
            this.node = top.node;
            this.done = null;
        } else if (key === 'π' || key === 'e' || key === 'Rand' || key === 'mr' || key === 'Ans' || VARKEY.test(key)) {
            // π, e or a letter after a number is times it, as on a TI: 2π, 2A, AB is A × B. After
            // +/– with no number yet it takes the sign instead: -A, -π
            cur = this.entry === 'typing' && this.value === '-0';
            if ((VARKEY.test(key) || key === 'π' || key === 'e') && !this.done && this.entry !== 'fresh' && !cur) {
                this.operator('×');
                if (!isFinite(+this.value)) return true; // what it worked out, 0 ÷ 0 ×, is an error
            }
            this.value = String(key === 'π' ? PI : key === 'e' ? Math.E : key === 'Rand' ? Math.random() :
                key === 'mr' ? this.memory : key === 'Ans' ? this.ans : stored[key.charAt(1)]);
            this.entry = 'result';
            // π, e and the letters stay as they are written; a random number, the memory and Ans show their digits
            this.node = key === 'π' || key === 'e' ? { t: 'const', name: key } : VARKEY.test(key) ? { t: 'const', name: key.charAt(1) } : null;
            if (cur) {
                this.value = String(-this.value);
                if (this.node) this.node = { t: 'neg', arg: this.node };
            }
            this.done = null;
        } else if (key === '(' || key === '%' || UNARY[key]) { // a bracket, or a function before its number: tan(
            if (this.levels.length >= MAX_LEVELS) return false;
            if (!this.done && this.entry !== 'fresh') this.operator('×'); // 5 ( means 5 × (, 5 tan 5 × tan(
            if (isFinite(+this.value)) {
                this.levels.push(newLevel(key === '(' ? null : key));
                this.entry = 'fresh';
                this.node = null;
            }
            this.done = null;
        } else if (key === ')') {
            if (this.levels.length < 2 || (this.entry === 'fresh' && !st.length)) return false;
            arg = this.operand();
            top = st.length ? reduce(st, '=', arg.val, arg.node) : arg;
            top = lvl.fn ? closed(lvl, top, deg, this.levels[this.levels.length - 2].stack) :
                { val: top.val, node: { t: 'group', arg: top.node } };
            this.levels.pop();
            this.value = String(top.val);
            this.entry = 'result';
            this.node = top.node;
        } else if (key === '=') {
            if (this.equals(deg) === false) return false;
        } else if (key === 'C') { // clears the current number only
            this.value = '0';
            this.entry = 'fresh';
            this.node = null;
            this.done = null;
        } else {
            return false;
        }
        return true;
    };

    Engine.prototype.fail = function () {
        var line = this.equation(this.stacks()), node = this.done || this.tree(), // drawn as its pieces are kept, a click finding them
            list = this.edit ? this.edit.list : node ? piecesOf(node, this.stacks()) : [];
        this.edit = null;
        this.failedEdit = list; // so the cursor can go into it and fix it
        this.levels = [newLevel()];
        this.value = '0';
        this.entry = 'fresh';
        this.node = null;
        this.done = null;
        this.error = true;
        this.failed = line;
    };

    Engine.prototype.press = function (key, deg) {
        var snap, first, hist, made = this.made, over;
        this.to = ''; // a result stored says so only till the next key
        this.made = null;
        if (made && wraps(key) && made.line === JSON.stringify(this.edit) && wrapOver(this, key, made.from, made.to)) return true;
        if (key === 'AC' || (this.edit && key === 'C')) {
            this.reset();
            return true;
        }
        // a key that makes a template, sin□, ˣ√□, □^□, starts the line as a tree to edit; the line
        // as it was again if the key is refused there, as one too deep
        if (!this.edit && !this.typing && this.fnFirst && structural(key, this.entry)) {
            snap = this.snapshot();
            hist = this.history.slice();
            this.liveEdit(key);
            if (this.insert(key)) return true;
            this.restore(snap);
            this.history = hist;
            return false;
        }
        if (this.edit) { // keys write at the cursor; '=' and the memory work out the equation first
            if (key === '=' && firstEmpty(this.edit.list)) { // a box still empty: there first
                this.edit.path = firstEmpty(this.edit.list);
                this.edit.at = 0;
                return true;
            }
            if (key === '=' || key === 'm+' || key === 'm-') {
                if (!this.commit(deg)) {
                    if (key !== '=') return false;
                    this.fail(); // it cannot be read, or worked out
                    return true;
                }
            } else if (key !== 'mc') {
                return this.insert(key);
            }
        }
        if (/^m[c+-]$/.test(key)) { // memory keys leave the calculation alone
            this.memory = key === 'mc' ? 0 : arith(key === 'm+' ? '+' : '–', this.memory, +this.value);
            if (key !== 'mc' && this.entry === 'typing') { // the next digit starts a new number
                this.node = num(this.value, true);
                this.entry = 'result';
            }
            return true;
        }
        snap = this.snapshot();
        first = this.fnFirst && leads(key, this.entry);
        over = this.done || this.error;
        if (!this.apply(key, deg)) {
            this.restore(snap);
            return false;
        }
        if ((over && !this.done) || (!this.typing && !this.tree())) this.drawn = false; // another line begins, or C took all of it: drawn as the mode is
        if (!isFinite(+this.value)) this.fail();
        else if (key === '=' && this.done) this.keep(); // the result, in the history
        this.track(snap, first ? '(' : key); // tan( is taken back as a bracket is
        return true;
    };

    // enters a parsed expression the way the keys would; false if a key is refused.
    // A function goes after its operand, as it does without tan-first, so it is
    // worked out the same; only one whose bracket is still open goes first
    Engine.prototype.type = function (tree, deg) {
        var first = this.fnFirst, typing = this.typing;
        this.fnFirst = false;
        this.typing = true; // its keys go on as keys, never into a tree to edit
        try {
            return this.typeIn(tree, deg, first);
        } finally {
            this.fnFirst = first;
            this.typing = typing;
        }
    };

    Engine.prototype.typeIn = function (tree, deg, first) {
        var self = this, ok = true, halted = false, st = this.levels[this.levels.length - 1].stack, unit = null;

        // After a waiting power, root or EE the first pasted operand stays in
        // one piece, as the text reads: 2^ and 1E2 make 2^(1E2), not (2^1)E2
        if (st.length && RANK[st[st.length - 1].op] === 3) {
            for (unit = tree; unit.t === 'bin' && RANK[unit.op] < 3; unit = unit.l);
            if (unit.t !== 'bin') unit = null;
        }

        function key(k, unit) { // unit: Grad (2), Deg (1) or Rad (0) for this key, if it has its own
            if (!ok || halted) return;
            ok = self.press(k, unit === undefined ? deg : unit === 2 ? 2 : !!unit);
            halted = self.error; // an error ends the calculation
        }

        // a bracket is left open where the text stops inside it, unless keys follow it
        function bracketed(n, tail) {
            var open = tail && !whole(n);
            key('(');
            go(n, open);
            if (!open) key(')');
        }

        // tail: no key is pressed after this part, so a function's open bracket can stay open
        function go(n, tail) {
            var i;
            if (n === unit) {
                unit = null;
                return bracketed(n, tail);
            }
            switch (n.t) {
                case 'num':
                    if (n.whole || n.v.replace(/\D/g, '').length > 15) { // not typed, or more digits than the keys take: entered whole
                        if (ok && !halted) ok = self.put(+n.v);
                    } else { // typed: the same digits again, and a typed sign
                        for (i = n.v.charAt(0) === '-' ? 1 : 0; i < n.v.length; i++) key(n.v.charAt(i));
                        if (n.v.charAt(0) === '-') key('+/–');
                    }
                    break;
                case 'const':
                    key(VAR.test(n.v) ? '#' + n.v : n.v); // π, e or a letter
                    break;
                case 'group':
                    key('(');
                    if (n.arg) go(n.arg, tail && n.open);
                    if (!(tail && n.open)) key(')');
                    break;
                case 'neg':
                    if (n.arg.t === 'bin') bracketed(n.arg, false); else go(n.arg, false);
                    key('+/–');
                    break;
                case 'fn':
                    if (first && n.open && tail) { // tan(45, as tan-first typing leaves it: open again
                        self.fnFirst = true;
                        key(n.key);
                        self.fnFirst = false;
                        go(n.arg.arg, true);
                        break;
                    }
                // falls through
                case 'post': // the keys apply to the operand typed before them
                    // a hundredth in a function typed first, as 2 + log(1%), keeps its brackets
                    // when the function goes after it, or the % would read as a share of the 2
                    if (n.arg.t === 'bin' || n.arg.t === 'neg' || (n.t === 'fn' && n.arg.t === 'post' && n.arg.key === '%' &&
                        !n.arg.share)) bracketed(n.arg, false); else go(n.arg, false);
                    key(n.key, n.deg);
                    break;
                default: // binary; the engine sorts out the precedence itself
                    if (n.l.t === 'bin' && RANK[n.l.op] < RANK[n.op]) bracketed(n.l, false); else go(n.l, false);
                    key(n.op);
                    if (n.r && n.r.t === 'bin' && RANK[n.r.op] <= RANK[n.op]) bracketed(n.r, tail); else if (n.r) go(n.r, tail);
            }
        }

        go(tree, true);
        return ok;
    };

    // a number replaces the displayed one; an equation is entered in its place.
    // whole: only a number or an equation, not the number a text starts with; drawn: its line drawn with its fractions
    Engine.prototype.paste = function (str, deg, whole, drawn) {
        var s = separators(money(String(str)).trim(), this.comma), n, tree, snap, hist, equals, add, row, tail = 0, e = this.edit,
            to = /\s*→\s*([A-J])\s*$/.exec(s); // 5 + 3 → A, as the history copies it: stored in A again
        if (to) s = s.slice(0, to.index);
        if (e) { // while editing it goes in at the cursor
            s = s.replace(/^=\s*/, '').replace(/=[^]*$/, '');
            add = s.length <= MAX_PASTE && tokens(s);
            if (!add || !add.length) return false;
            add = structure(add);
            row = rowIn(e.list, e.path);
            if (e.at && runsInto(row[e.at - 1], add[0])) add.unshift({ p: [tok('×')] }); // 3 after 2! is 2! × 3, as typed
            if (row[e.at] && runsInto(add[add.length - 1], row[e.at])) {
                add.push({ p: [tok('×')] });
                tail = 1;
            }
            if (rowSize(e.list) + rowSize(add) > MAX_EDIT) return false;
            Array.prototype.splice.apply(row, [e.at, 0].concat(add));
            e.at += add.length - tail;
            if (drawn) this.drawFractions();
            return true;
        }
        if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) { // 1e2 and 1E2 alike
            n = parseFloat(s);
        } else {
            s = s.replace(/^=\s*/, '');
            equals = s.indexOf('=') > -1; // "2 + 3 =" and "2 + 3 = 5" are evaluated
            tree = s.length <= MAX_PASTE && parse(equals ? s.slice(0, s.indexOf('=')) : s);
            if (tree) {
                snap = this.snapshot();
                hist = this.history.slice();
                if (this.entry !== 'fresh') this.press('C');
                if (drawn) { // before its keys, so DEL goes back through it as it is
                    if (this.error) { // or its first key would begin a line of the usual look
                        this.error = false;
                        this.failed = '';
                        this.failedEdit = null;
                    }
                    this.drawn = true;
                }
                if (this.type(tree, deg)) {
                    if (to && !this.error) this.store(to[1], deg);
                    else if (equals && !this.error) this.press('=', deg);
                    // an unfinished function, tan(45: in the editor, the cursor in its box
                    else if (!this.error && this.levels.some(function (l) { return !!l.fn; })) this.startEdit();
                    return true;
                }
                this.restore(snap);
                this.history = hist;
                return false; // an equation is pasted whole or not at all
            }
            if (whole) return false;
            n = parseFloat(s); // not an equation: as before, a text that starts with a number
        }
        return this.put(n);
    };

    // puts a number in the display, in place of the one shown
    Engine.prototype.put = function (n) {
        var snap;
        if (!isFinite(n)) return false;
        if (this.edit) return this.insertPiece({ p: [{ t: 'num', v: String(n), whole: true }] });
        snap = this.snapshot();
        if (this.done || this.error) this.drawn = false;
        this.error = false;
        this.failed = '';
        this.value = String(n);
        this.entry = 'result';
        this.node = null;
        this.done = null;
        this.track(snap, 'paste');
        return true;
    };

    // the expression being built, null when nothing was entered yet
    Engine.prototype.tree = function () {
        var node = this.node ||
                (this.entry === 'typing' ? { t: 'num', v: this.value, typed: true } :
                    this.entry === 'result' ? num(this.value) : null),
            st, d, i;
        for (d = this.levels.length - 1; d >= 0; d--) {
            st = this.levels[d].stack;
            for (i = st.length - 1; i >= 0; i--) {
                node = { t: 'bin', op: st[i].op, l: st[i].node, r: node };
            }
            if (d) node = this.levels[d].fn ? { t: 'open', fn: this.levels[d].fn, arg: node } :
                { t: 'open', arg: node };
        }
        return node;
    };

    // true while there is only a number, no expression yet: π or e alone shows its value too,
    // while a letter alone shows as the letter, B, whatever it holds: 0 would look as if none went in
    Engine.prototype.plain = function () {
        var node = this.tree();
        return !node || node.t === 'num' || (node.t === 'const' && !/^[A-J]$/.test(node.name));
    };

    // the equation, drawn as the editor draws it; stacked: each division drawn as a fraction,
    // for fraction mode. After a key of two numbers, the box of the number it waits for: 5 nCr □
    Engine.prototype.equation = function (stacked) {
        var node, list;
        if (this.edit) return drawRow(this.edit.list, [], null);
        if (this.error) return this.failed;
        if (this.done && this.to) return drawnNode(this.done, stacked) + ' → ' + this.to; // 8 → A says where it went
        if (this.done) return this.done.t === 'num' ? '' : drawnNode(this.done, stacked) + ' ='; // "9 =" says nothing
        if (!(node = this.tree())) return '';
        list = piecesOf(node, stacked);
        return drawRow(list, [], null) + (list.length && opPiece(list[list.length - 1], /^(nCr|nPr|mod|gcd|lcm|EE)$/) ?
            '<span class="calc-fr-empty calc-focus calc-next"></span>' : '');
    };

    Engine.stack = stack;

    // the equation as plain text, for the clipboard
    Engine.prototype.text = function () {
        if (this.edit) return tokText(unpiece(this.edit.list));
        // a line that failed is kept drawn: its pieces give it as text, ²√(-16), not 2√(-16)
        if (this.error && this.failedEdit && this.failedEdit.length) {
            return tokText(unpiece(this.failedEdit)) + (/ =$/.test(this.failed) ? ' =' : '');
        }
        if (this.done) return this.done.t === 'num' && !this.to ? '' : asPlain(function () { return show(this.done); }.bind(this)) + (this.to ? ' → ' + this.to : ' =');
        return this.tree() ? asPlain(function () { return show(this.tree()); }.bind(this)) : '';
    };

    // ---------- the cursor ---------- //

    // puts the cursor at the end of what the display shows: the equation being
    // entered, the finished one after '=', or the one that failed; inside what is
    // still open of it, as tan(45. False if there is nothing to change, as with a result alone
    Engine.prototype.startEdit = function () {
        var node, list;
        if (this.edit) return true;
        if (this.error) list = JSON.parse(JSON.stringify(this.failedEdit || []));
        else list = ((node = this.done || this.tree())) ? piecesOf(node, this.stacks()) : [];
        if (!list.length || (list.length === 1 && !list[0].s && list[0].p[0].whole)) return false;
        this.edit = { list: list, path: [], at: list.length };
        openCursor(this.edit);
        return true;
    };

    // a key that makes a template: a function, a root, a power, a logarithm; a key of two
    // numbers, or x², x!, % and 1/x, with no number before it. ÷ is not one: typed straight on,
    // 1 + 2 ÷ 3 × 4 is worked out as it reads, and drawn with its fraction in fraction mode;
    // only in the line being edited does it make one, its bottom a box of its own
    function structural(key, entry) {
        return opens(key) || /^(x√y|yx|logy)$/.test(key) ||
            (entry === 'fresh' && (TEMPLATE_OPS.test(key) || /^(x[23!]|%|1\/x)$/.test(key)));
    }

    // the line as it is entered so far, as a tree to edit, for a key that makes a template.
    // After a result a new line starts; x√y, yˣ and logᵧ take the result as their number
    Engine.prototype.liveEdit = function (key) {
        var node, list = [], drawn = this.drawn && !this.done && !this.error; // a new line has its own look
        if (!this.error) {
            if (this.done) {
                if (/^(x√y|yx|logy)$/.test(key)) list = [{ p: [{ t: 'num', v: this.value, whole: true }] }];
            } else if ((node = this.tree())) {
                list = piecesOf(node, this.stacks());
            }
        }
        this.reset();
        this.drawn = drawn;
        this.edit = { list: list, path: [], at: list.length };
        openCursor(this.edit);
    };

    // enters the edited equation the way the keys would, in place of the
    // calculation; false, and still editing, if it cannot be read or worked out
    Engine.prototype.commit = function (deg) {
        var tree = parse(unpiece(this.edit.list)), snap = this.snapshot(), hist = this.history.slice(), drawn = this.drawn;
        if (!tree) return false;
        this.reset();
        this.drawn = drawn;
        if (this.type(tree, deg) && !this.error) return true;
        this.restore(snap);
        this.history = hist;
        return false;
    };

    // the cursor to a place of the line, outside any template
    Engine.prototype.cursor = function (at) {
        var e = this.edit;
        if (!e) return false;
        e.path = [];
        e.at = Math.max(0, Math.min(e.list.length, at));
        return true;
    };

    // the arrow keys: 'left', 'right', 'home' or 'end'. Into a template's boxes and out of
    // them, through the whole line. ◀ from the end of the line goes into it
    Engine.prototype.move = function (how) {
        var e = this.edit;
        if (!e) {
            if (!this.done && !this.error && (how === 'right' || how === 'end')) return false; // the cursor is at the end already
            if (!this.startEdit()) return false;
            e = this.edit;
            if (how === 'home' || how === 'right') return this.cursor(0);
            if (!this.done && !this.error) stepLeft(e);
            return true;
        }
        if (how === 'home' || how === 'end') return this.cursor(how === 'home' ? 0 : e.list.length);
        return how === 'left' ? stepLeft(e) : stepRight(e);
    };

    // Tab: to the start of the next box, back: to the end of the one before; past the last,
    // out of them, to the end of the line
    Engine.prototype.tab = function (back) {
        var e = this.edit, from, n;
        if (!e) return false;
        from = pathKey(e.path) + '|' + e.at;
        for (n = 0; n < 4 * MAX_EDIT && (back ? stepLeft(e) : stepRight(e));) {
            n++;
            if (e.path.length && e.at === (back ? rowIn(e.list, e.path).length : 0) && pathKey(e.path) + '|' + e.at !== from) return true;
        }
        this.cursor(back ? 0 : e.list.length);
        return pathKey(e.path) + '|' + e.at !== from;
    };

    // a click on a piece (its row and place: 'row|i', the cursor after it if after) or on
    // a box (its row: the cursor at its end)
    Engine.prototype.place = function (spec, after) {
        var e = this.edit, parts = String(spec).split('|'), path, row;
        if (!e || !(path = pathOf(e.list, parts[0]))) return false;
        row = rowIn(e.list, path);
        e.path = path;
        e.at = parts.length > 1 ? Math.max(0, Math.min(row.length, (+parts[1] | 0) + (after ? 1 : 0))) : row.length;
        return true;
    };

    // the place between two pieces nearest to chars characters from the start of the equation
    function placeAt(list, chars) {
        var i, sum = 0, best = 0, gap = Infinity;
        for (i = 0; i <= list.length; i++) {
            if (Math.abs(sum - chars) < gap) {
                gap = Math.abs(sum - chars);
                best = i;
            }
            if (i < list.length) sum += untag(html(list[i])).length;
        }
        return best;
    }

    // a click in the shown equation, chars characters from its start: the
    // cursor goes to the nearest place between two pieces
    Engine.prototype.point = function (chars, deg) {
        var was = !!this.edit, e, best;
        if (!this.startEdit()) return false;
        e = this.edit;
        best = placeAt(e.list, chars);
        if (!was && best === e.list.length && !this.done && !this.error) {
            this.edit = null; // the end of the equation being entered: where it was
            return false;
        }
        return this.cursor(best);
    };

    // what is selected of the shown equation, from and to characters from its start, or each
    // { r: the key of a box's row, i: a place in it }; neither given: all of the line. The row it
    // is in, its path and the places it goes from and to; null if nothing of it is selected
    function spanIn(e, from, to) {
        var list = e.edit.list, path = [], row = list, i, j;
        if (from && typeof from === 'object') { // in a box: its row, and the places in it
            path = pathOf(list, from.r);
            row = path && rowIn(list, path);
            if (!row) return null;
            i = from.i;
            j = Math.min(to.i, row.length);
        } else { // a selection is of the line, its templates whole
            i = from === undefined ? 0 : placeAt(list, from);
            j = to === undefined ? list.length : placeAt(list, to);
        }
        return i < j ? { path: path, row: row, i: i, j: j } : null;
    }

    // takes what is selected out of the shown equation and leaves the cursor in its place; all
    // of it, and the display is cleared. False if there is nothing of an equation to take
    function take(e, from, to) {
        var was = e.edit, span;
        if (!e.startEdit()) return false; // a result alone: the keys and a paste replace it as it is
        if (!(span = spanIn(e, from, to))) {
            e.edit = was;
            return false;
        }
        span.row.splice(span.i, span.j - span.i);
        e.edit.path = span.path;
        e.edit.at = span.i;
        if (!e.edit.list.length) e.reset(); // all of it: the display cleared
        return true;
    }

    // a function key over what is selected takes it as its number, as if it were typed in brackets:
    // sin over 30 is sin(30), √ over 2 + 7 is √(2 + 7), x² over 2 + 3 is (2 + 3)², ˣ√y over 3 is
    // ³√□. The cursor goes after it, or into the box still empty. False, and nothing changes, if it cannot
    function wrapOver(e, key, from, to) {
        var snap = e.snapshot(), hist = e.history.slice(), span, part, size, r;
        if (!e.startEdit()) return false; // a result alone: the key works on it as it does
        if (!(span = spanIn(e, from, to))) {
            e.restore(snap);
            return false;
        }
        size = span.row.length;
        r = pathKey(span.path); // the row it is in, before the cursor goes into a box of what is made
        e.to = '';
        part = span.row.splice(span.i, span.j - span.i);
        e.edit.path = span.path.slice();
        e.edit.at = span.i;
        if (!opens(key)) { // a key after its number: the part put back before it, in brackets unless it is one number
            Array.prototype.splice.apply(span.row, [span.i, 0].concat(part));
            e.edit.at = span.i + part.length;
            if (operandStart(span.row, e.edit.at) !== span.i || operandEnd(span.row, span.i) !== e.edit.at) {
                span.row.splice(e.edit.at, 0, { p: [tok(')')] });
                span.row.splice(span.i, 0, { p: [tok('(')] });
                e.edit.at += 2;
            }
        }
        if (!(opens(key) ? e.insert(key, bare(part)) : e.insert(key))) {
            e.restore(snap);
            e.history = hist;
            return false;
        }
        // what it made, which a function key pressed next, with nothing else done, takes in turn:
        // log, log, log over 8 is log(log(log(8))), not a log in the box of the one before
        e.made = { from: { r: r, i: span.i }, to: { r: r, i: span.j + span.row.length - size }, line: JSON.stringify(e.edit) };
        return true;
    }

    // a function key, which takes what is selected as its number
    function wraps(key) {
        return opens(key) || /^(x[23!]|%|1\/x|x√y|yx|logy)$/.test(key);
    }

    // what is selected in the shown equation is replaced, as in a box of text: by
    // what write, a paste or a key, puts in, and with none it is only taken out.
    // At the end of the equation the keys work again as they always do.
    // False, and nothing changes, if write refuses
    function over(e, from, to, deg, write) {
        var snap = e.snapshot(), hist = e.history.slice();
        if (!take(e, from, to)) return write ? write() : false;
        if (write && !write()) {
            e.restore(snap);
            e.history = hist;
            return false;
        }
        return true;
    }

    // pasted text in place of what is selected; all of it: pasted as into a cleared display
    Engine.prototype.pasteOver = function (str, deg, from, to) {
        var self = this;
        return over(this, from, to, deg, function () { return self.paste(str, deg); });
    };

    // a key pressed while a part of the equation is selected writes in its place, and a
    // function key takes it as its number. With all of it selected, as with a result: a key
    // that starts a number does so in its place, a function is of all of it, and an operator
    // goes on from the equation
    Engine.prototype.pressOver = function (key, deg, from, to) {
        var self = this;
        if (/^(AC|C|=|m[c+-])$/.test(key)) return this.press(key, deg); // these write nothing
        // a number alone already is what a function works on: √ over 9 is 3 at once, as it always was
        if (wraps(key) && !(from === undefined && !this.edit && this.plain()) &&
            wrapOver(this, key, from, to)) return true;
        if (from === undefined && !/^([\d.π(]|e|Ans|mr|Rand|#[A-J])$/.test(key)) {
            if (this.edit) this.cursor(this.edit.list.length);
            return this.press(key, deg);
        }
        return over(this, from, to, deg, function () { return self.press(key, deg); });
    };

    // what is selected of the shown equation as text, written as text() writes all of it, so that it
    // pastes back as it was: √(2 + 7), ^(tan(5)³), log₂(8). '' if nothing of an equation is selected
    Engine.prototype.textOf = function (from, to) {
        var was = this.edit, span, text = '';
        if (!this.startEdit()) return '';
        if ((span = spanIn(this, from, to))) text = tokText(unpiece(span.row.slice(span.i, span.j)));
        this.edit = was;
        return text;
    };

    // DEL takes out what is selected; false if nothing of the equation is
    Engine.prototype.cut = function (from, to, deg) {
        return over(this, from, to, deg);
    };

    // a key at the cursor. A function, a root, a power or a logarithm comes as its template,
    // the cursor in its first empty box; x√y, yˣ, logᵧ and 1/x take the number before them
    // into it, 3 x√y is ³√□; a key of two numbers, x², x!, % and 1/x with none before come
    // with a box for it. After a number a function means times it: 5 sin is 5 × sin□. Given
    // pieces, a function, a root or a power of e, 2 or 10 has them in its box, the cursor after it
    Engine.prototype.insert = function (key, given) {
        var e = this.edit, row = rowIn(e.list, e.path), at = e.at, s = operandStart(row, at), has = s < at,
            add = [], enter = null, take = false, after = 0, made, prev, tail = 0;

        function inside() { // a function's box takes the number after the cursor: sin before 2 is sin(2)
            var end = operandEnd(row, at);
            after = end - at;
            return row.slice(at, end);
        }

        function times() {
            if (has) add.push({ p: [tok('×')] });
            has = false;
        }

        // ) in a box with no ( of its own before the cursor closes the box: a function's, as
        // its bracket; a fraction's, a power's or a root's, the ) then going on after it
        if (key === ')' && e.path.length && !unclosed(row, at)) {
            made = e.path.pop();
            row = rowIn(e.list, e.path);
            e.at = made.i + 1;
            if (row[made.i].s === 'fn' || row[made.i].k === '√' || row[made.i].k === '∛' || (row[made.i].s === 'logb' && made.k === 1)) return true;
            if (this.insert(')')) return true;
            e.path.push(made); // nothing for it to close after the box either: the cursor stays in it
            e.at = at;
            return false;
        }
        if (key === ')' && (!unclosed(row, at) || startOf(row, at) || infixAt(row, at - 1))) return false; // nothing for it to close, or nothing in it
        if (key === '.' && pointIn(row, at)) return false; // a number has one point, as typed straight on

        if (UNARY[key] && UNARY[key].t === 'fn') { // √ and ∛ are roots, sin and the rest functions
            times();
            add.push({ s: key === '√' || key === '∛' ? 'root' : 'fn', k: key, b: [given || inside()] });
            enter = [add.length - 1, 0];
        } else if (key === 'x√y') {
            add.push({ s: 'root', k: 'x√y', b: [has ? row.slice(s, at) : [], []] });
            take = has;
            enter = [0, has ? 1 : 0];
        } else if (key === 'logy') {
            add.push({ s: 'logb', b: [[], has ? row.slice(s, at) : []] });
            take = has;
            enter = [0, 0];
        } else if (key === 'yx') {
            if (!has) add.push({ s: 'box', b: [[]] });
            add.push({ s: 'pow', b: [[]] });
            enter = [0, 0];
        } else if (key === 'ex' || key === '2x' || key === '10x') {
            times();
            add = add.concat(key === 'ex' ? [{ p: [{ t: 'const', v: 'e' }] }] : digitPieces(key.slice(0, -1)));
            add.push({ s: 'pow', b: [given || []] });
            enter = [add.length - 1, 0];
        } else if (key === '+/–' && has) { // the sign of the number before the cursor: -4 for 4, 4 again for -4
            if (s > 0 && opPiece(row[s - 1], /^-$/) && row[s - 1].p[0].c === '-') {
                row.splice(s - 1, 1);
                e.at--;
            } else {
                if (rowSize(e.list) >= MAX_EDIT) return false;
                row.splice(s, 0, { p: [tok('-', '-')] });
                e.at++;
            }
            return true;
        } else if (key === '+/–' && at && opPiece(row[at - 1], /^-$/) && !infixAt(row, at - 1)) { // after a sign it takes it back, as the key does
            row.splice(at - 1, 1);
            e.at--;
            return true;
        } else if (TEMPLATE_OPS.test(key) && !has) {
            add.push({ s: 'tpl', k: key, b: [[], []] });
            enter = [0, 0];
        } else if (key === 'x2' || key === 'x3') {
            if (!has) {
                add.push({ s: 'box', b: [[]] });
                enter = [0, 0];
            }
            add.push({ s: 'pow', b: [digitPieces(key.charAt(1))] });
        } else if ((key === 'x!' || key === '%') && !has) {
            add.push({ s: 'box', b: [[]] }, { p: [tok(key === 'x!' ? '!' : '%')] });
            enter = [0, 0];
        } else if (key === '1/x' && this.stacks()) { // 1 over it
            add.push({ s: 'frac', b: [digitPieces('1'), has ? bare(row.slice(s, at)) : []] });
            take = has;
            if (!has) enter = [0, 1];
        } else if (key === '÷' && this.stacks()) { // the number before it on top, the cursor below
            add.push({ s: 'frac', b: [has ? bare(row.slice(s, at)) : [], []] });
            take = has;
            enter = [0, has ? 1 : 0];
        } else if (key === '1/x') {
            add = digitPieces('1').concat([{ p: [tok('÷', '/')] }, { s: 'box', b: [has ? row.slice(s, at) : []] }]);
            take = has;
            if (!has) enter = [2, 0];
            if (opPiece(row[(has ? s : at) - 1] || { p: [] }, /^(÷|mod|nCr|nPr|gcd|lcm|EE)$/)) { // 8 ÷ (1/2), not (8 ÷ 1)/2
                add = [{ p: [tok('(')] }].concat(add, [{ p: [tok(')')] }]);
                if (enter) enter[0]++;
            }
        } else {
            // the guards of the keys: an operator typed again takes the old one's place, taken out
            // only once the key is taken; × ÷ + with nothing before them to work on are refused,
            // while – is then a sign, as it is after × ÷ ᴇ mod: 2 × –3, 5ᴇ–3
            if (INFIX_KEYS.test(key)) {
                if (infixAt(row, at - 1)) {
                    if (key !== '–' || opPiece(row[at - 1], /^[+-]$/)) {
                        s = at - 1;
                        take = true;
                    }
                } else if (at && opPiece(row[at - 1], /^-$/)) {
                    return false; // after a sign, as × after the – of 5 × –
                } else if (startOf(row, at)) {
                    if (key !== '–') return false;
                } else if (infixAt(row, at)) {
                    after = 1; // the one after the cursor, in its place
                }
            }
            made = written(key, this);
            if (!made) return false;
            if (key === '.' && !(at && digitPiece(row[at - 1]))) add = digitPieces('0'); // .9 is 0.9, as the keys show it
            add.push(made);
        }
        // a number that would run into the one beside it, Ans after 2 as 23, 5 after 2! as 2!5, has
        // × between them; so has the 1 of 1/x after the 2 of 2A, which it does not take
        prev = row[(take ? s : at) - 1];
        if (add.length && prev && (runsInto(prev, add[0]) || (take && digitPiece(prev) && digitPiece(add[0])))) {
            add.unshift({ p: [tok('×')] });
            if (enter) enter[0]++;
        }
        if (add.length && row[at + after] && runsInto(add[add.length - 1], row[at + after])) {
            add.push({ p: [tok('×')] });
            tail = 1; // the cursor before it, after what was put in
        }
        if (rowSize(e.list) + rowSize(add) - (take ? rowSize(row.slice(s, at)) : 0) - rowSize(row.slice(at, at + after)) > MAX_EDIT) return false;
        if (e.path.length >= MAX_LEVELS - 1 && add.some(function (p) { return p.s; })) return false; // as deep as brackets go
        if (take) {
            row.splice(s, at - s);
            at = s;
        }
        Array.prototype.splice.apply(row, [at, after].concat(add));
        if (enter && !given) {
            e.path.push({ i: at + enter[0], k: enter[1] });
            e.at = 0;
        } else {
            e.at = at + add.length - tail;
        }
        return true;
    };

    // true if the piece at k of a row is an operator between two numbers: + – × ÷ mod nCr nPr gcd
    // lcm ᴇ. Not a sign, the – with nothing, a ( or an operator before it, as in 5 × –3
    function infixAt(row, k) {
        return k >= 0 && !!row[k] && opPiece(row[k], INFIX_PIECES) && !(opPiece(row[k], /^-$/) && (startOf(row, k) || infixAt(row, k - 1)));
    }

    // true if the piece b, a number, would run into the piece a before it: digits into Ans, which
    // is one number, or a number after 5!, 5%, a power or a box, which is not read as times it
    function runsInto(a, b) {
        if (!digitPiece(b) && !wholePiece(b)) return false;
        return wholePiece(a) || (digitPiece(a) && wholePiece(b)) || opPiece(a, /^[!%]$/) || /^(pow|box|tpl)$/.test(a.s);
    }

    // a number put in whole: Ans, the memory, a random number
    function wholePiece(p) {
        return !p.s && p.p.length === 1 && p.p[0].t === 'num' && !p.p[0].d;
    }

    // true at the start of a row, or just after a (: no number before it
    function startOf(row, at) {
        return !at || opPiece(row[at - 1], /^\($/);
    }

    // true if a ( before at in the row is still open
    function unclosed(row, at) {
        var depth = 0, k;
        for (k = 0; k < at; k++) {
            if (opPiece(row[k], /^\($/)) depth++;
            else if (opPiece(row[k], /^\)$/) && depth) depth--;
        }
        return depth > 0;
    }

    // true if the number the cursor is in, its digits before it and after it, has a point
    function pointIn(row, at) {
        var i = at, j = at;
        while (i > 0 && digitPiece(row[i - 1])) i--;
        while (j < row.length && digitPiece(row[j])) j++;
        return row.slice(i, j).some(function (p) { return p.p[0].v === '.'; });
    }

    // a piece at the cursor, as a result from the history: × between it and a number it would run into
    Engine.prototype.insertPiece = function (piece) {
        var e = this.edit, row = rowIn(e.list, e.path), add = [piece], tail = 0;
        if (e.at && runsInto(row[e.at - 1], piece)) add.unshift({ p: [tok('×')] });
        if (row[e.at] && runsInto(piece, row[e.at])) {
            add.push({ p: [tok('×')] });
            tail = 1;
        }
        if (rowSize(e.list) + add.length > MAX_EDIT) return false;
        Array.prototype.splice.apply(row, [e.at, 0].concat(add));
        e.at += add.length - tail;
        return true;
    };

    // DEL while editing: the piece before the cursor, as the line typed out would lose it. Of a
    // template before it, the last of its last box; an empty one goes whole
    Engine.prototype.delEdit = function () {
        var e = this.edit, row = rowIn(e.list, e.path), p, up, parent;
        function empty(q) {
            return !!q.s && q.b.every(function (r) { return !r.length; });
        }
        if (e.at > 0) {
            p = row[e.at - 1];
            if (p.s && !empty(p)) { // as typed out: the last of it goes, 8 of ³√8, 4 of 12/34
                stepLeft(e);
                return this.delEdit();
            }
            row.splice(--e.at, 1);
        } else if (e.path.length) {
            // at the start of a box, as the same line typed out: what comes before it goes. That
            // is the template itself (the bar of 12/34, the nCr of 5 nCr 2, the sin( of sin(30)),
            // what is in its boxes staying in its place, unless the box is the first operand of
            // a fraction, nCr or root, with the template's own sign after it: what is before
            // the template goes then
            up = e.path[e.path.length - 1];
            parent = rowIn(e.list, e.path.slice(0, -1));
            p = parent[up.i];
            e.path.pop();
            if (row.length && !up.k && (p.s === 'frac' || p.s === 'tpl' || p.k === 'x√y')) {
                e.at = up.i;
                return e.at > 0 ? this.delEdit() : true;
            }
            parent.splice.apply(parent, [up.i, 1].concat([].concat.apply([], p.b)));
            e.at = up.i + p.b.slice(0, up.k).reduce(function (n, r) { return n + r.length; }, 0);
        } else {
            return false;
        }
        if (!e.list.length) this.reset();
        return true;
    };

    // Enter while editing: to the first empty box; with none, out of the boxes to the end
    // of the line, which then shows what will be worked out. False there: = works it out
    Engine.prototype.enterEdit = function () {
        var e = this.edit, empty = firstEmpty(e.list);
        if (empty) {
            e.path = empty;
            e.at = 0;
            return true;
        }
        if (!e.path.length) return false;
        return this.cursor(e.list.length);
    };

    // fraction mode turned on or off: the line being edited has its divisions as fractions, or
    // its fractions as divisions, as the line is drawn in that mode. The cursor stays by the
    // piece it was next to, or in the box it was in
    Engine.prototype.setFraction = function (on) {
        this.fraction = !!on;
        if (!on) this.drawn = false;
        restack(this.edit, on);
    };

    // the line drawn with its fractions out of fraction mode, till another begins or a/b is turned off
    Engine.prototype.drawFractions = function () {
        this.drawn = true;
        restack(this.edit, true);
    };

    function restack(e, on) {
        var row, found = null;
        if (!e) return;
        row = rowIn(e.list, e.path);
        if (e.at > 0) row[e.at - 1].cur = 'after';
        else if (row.length) row[0].cur = 'before';
        else if (e.path.length) rowIn(e.list, e.path.slice(0, -1))[e.path[e.path.length - 1].i].curBox = e.path[e.path.length - 1].k;
        e.list = on ? toFracs(e.list) : fromFracs(e.list);
        (function look(r, path) {
            r.forEach(function (p, i) {
                if (!found && p.cur) found = { path: path, at: p.cur === 'after' ? i + 1 : i };
                if (!found && p.curBox !== undefined && p.b && p.b[p.curBox]) found = { path: path.concat([{ i: i, k: p.curBox }]), at: 0 };
                delete p.cur;
                delete p.curBox;
                if (p.s) {
                    p.b.forEach(function (box, k) {
                        look(box, path.concat([{ i: i, k: k }]));
                    });
                }
            });
        })(e.list, []);
        e.path = found ? found.path : [];
        e.at = found ? found.at : e.list.length;
    }

    // the equation while editing, the cursor in it
    Engine.prototype.editView = function () {
        return { html: drawRow(this.edit.list, [], this.edit) };
    };

    // A sum worked out as the calculator does, pasted whole and =, in a unit of angles (deg): its number, or null where
    // it is not read or gives an error. comma: written with the comma as its decimal mark. The instant answers' sums and
    // the notes' lines alike (page/reader.js, notes.js)
    Engine.workOut = function (text, deg, comma) {
        var e = new Engine(), v;
        try {
            e.comma = !!comma;
            if (!e.paste(text, deg, true) || e.error) return null;
            e.press('=', deg);
            v = +e.value;
            return e.error || !isFinite(v) ? null : v;
        } catch (err) {
            return null;
        }
    };

    Engine.stats = stats;
    Engine.pairs = pairs;
    Engine.format = format;
    Engine.group = group;
    Engine.decimal = decimal;
    Engine.comma = comma;
    Engine.fraction = shownFraction;
    Engine.LETTERS = LETTERS;
    Engine.lettersOf = lettersOf;
    Engine.dms = dms;
    Engine.angleAlone = angleAlone;
    Engine.graph = graph;
    Engine.keyPoints = keyPoints;
    Engine.trace = trace;
    Engine.contour = contour;
    Engine.traceAlong = traceAlong;
    Engine.slope = slope;
    Engine.area = area;
    Engine.areaBetween = areaBetween;
    Engine.polarArea = polarArea;
    Engine.polarOnce = polarOnce;
    Engine.polarPast = polarPast;
    Engine.winding = winding;
    Engine.polygonArea = polygonArea;
    Engine.polygonPart = polygonPart;
    Engine.closedCurve = closedCurve;
    Engine.curveOfX = curveOfX;
    Engine.relation = relation;
    Engine.within = within;
    Engine.holds = holds;
    Engine.plane = plane;
    Engine.sequence = sequence;
    Engine.slopeField = slopeField;
    Engine.solveField = solveField;
    Engine.numbers = numbers;
    Engine.points = points;
    Engine.shape = shape;
    Engine.filled = filled;
    Engine.ofX = ofX;
    Engine.listOf = listOf;
    Engine.pointOf = pointOf;
    Engine.chances = chances;
    Engine.valued = valued;
    Engine.polarRelation = polarRelation;
    Engine.fitLine = fitLine;
    Engine.fit = fit;
    Engine.fitModel = fitModel;
    Engine.named = named;
    Engine.tree = tree;
    Engine.spans = spans;
    Engine.regionArea = regionArea;
    Engine.regionKeep = regionKeep;
    Engine.onRelation = onRelation;
    Engine.relationSlope = relationSlope;

    root.CalcEngine = Engine;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = Engine;
    }
})(typeof window !== 'undefined' ? window : this);

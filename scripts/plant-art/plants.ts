import {
  along,
  BLUSH,
  type Curve,
  clipped,
  curve,
  DEW,
  dot,
  FRESH,
  ground,
  group,
  INK,
  LEAF,
  oval,
  PALE,
  path,
  type Side,
  steps,
  teeth,
  tentacles,
  WINE,
  xy,
} from "./shapes";

const MIRROR = "matrix(-1 0 0 1 160 0)";

function venusFlytrap() {
  const lobe = "M80 92C62 94 41 80 39 57C37 36 52 22 66 26C76 29 80 40 80 52Z";
  const rim: Curve = [
    [74, 93],
    [34, 92],
    [24, 30],
    [68, 25],
  ];
  const half =
    teeth(rim, 11, 17, 4.6, INK, [0.1, 0.97]) +
    path(lobe, { fill: FRESH }) +
    path("M76 82C71 87 48 77 46 57C44 42 55 32 65 34C73 36 77 45 77 55Z", { fill: BLUSH }) +
    clipped(
      "face",
      "M76 82C71 87 48 77 46 57C44 42 55 32 65 34C73 36 77 45 77 55Z",
      path("M80 84C66 78 54 68 49 52M80 74C68 68 60 58 56 42M80 62C74 56 69 48 67 36", {
        stroke: WINE,
        w: 1.6,
        opacity: 0.45,
      }),
      path("M80 30V90C66 82 72 56 70 30Z", { fill: WINE, opacity: 0.5 }),
    ) +
    path("M62 56L59 50M66 68L61 65M58 68L53 66", { stroke: INK, w: 1.8 });
  const closedTrap = (transform: string) => {
    const edge: Curve = [
      [3, -3],
      [8, -25],
      [34, -26],
      [41, -6],
    ];
    return group(
      transform,
      teeth(edge, 8, 11, 3.6, INK, [0.12, 0.95]),
      path("M0 0C3 -26 36 -30 43 -6C44 2 38 8 28 9C16 11 4 8 0 0Z", { fill: FRESH }),
      path("M0 0C6 8 18 11 28 9C38 8 44 2 43 -6C36 0 14 4 0 0Z", { fill: LEAF }),
      path("M10 -10C16 -18 27 -19 34 -10", { stroke: PALE, w: 2 }),
    );
  };
  return [
    path("M80 142C70 124 58 112 40 108", { stroke: LEAF, w: 8 }),
    path("M80 142C90 126 104 116 122 114", { stroke: LEAF, w: 8 }),
    closedTrap("translate(42 109) rotate(14) scale(-.86 .86)"),
    closedTrap("translate(119 115) rotate(-12) scale(.76)"),
    path("M80 144C64 132 60 112 66 101C70 95 77 98 80 90C83 98 90 95 94 101C100 112 96 132 80 144Z", { fill: LEAF }),
    path("M80 144V92C83 98 90 95 94 101C100 112 96 132 80 144Z", { fill: INK, opacity: 0.28 }),
    half,
    group(MIRROR, half.replaceAll("face", "face2")),
    path("M80 48C83 62 83 80 80 95C77 80 77 62 80 48Z", { fill: INK }),
    ground(),
  ].join("");
}

function trumpet(transform: string, id: string) {
  const tube = "M-4 0C-5 -42 -7 -78 -16 -106C-8 -99 8 -99 16 -106C7 -78 5 -42 4 0Z";
  // Narrow neck, wavy skirt and a small point on top: the lid of a white-topped pitcher.
  const lid =
    "M-6 -104C-5 -113 -9 -117 -18 -117C-29 -117 -31 -127 -24 -131C-25 -139 -14 -142 -9 -139C-5 -142 -2 -145 0 -150C2 -145 5 -142 9 -139C14 -142 25 -139 24 -131C31 -127 29 -117 18 -117C9 -117 5 -113 6 -104Z";
  return group(
    transform,
    path(lid, { fill: DEW, stroke: WINE, w: 2.6 }),
    clipped(
      `${id}-lid`,
      lid,
      path("M-14 -100C-8 -112 -8 -118 0 -126C8 -118 8 -112 14 -100Z", { fill: BLUSH }),
      path(
        "M0 -104V-138M0 -112C-7 -120 -14 -123 -24 -124M0 -112C7 -120 14 -123 24 -124M0 -121C-4 -128 -9 -132 -15 -135M0 -121C4 -128 9 -132 15 -135",
        { stroke: WINE, w: 1.9 },
      ),
    ),
    oval(0, -106, 16, 5.4, { fill: INK }),
    path(tube, { fill: FRESH }),
    clipped(
      `${id}-tube`,
      tube,
      path("M-20 -110H20V-88C10 -80 -8 -84 -20 -76Z", { fill: DEW }),
      path("M2 0C3 -44 4 -76 8 -108H22V0Z", { fill: LEAF, opacity: 0.8 }),
      path(
        "M-12 -106C-7 -88 -5 -72 -4 -56M-5 -104C-3 -82 -2 -64 -1 -42M3 -104C2 -84 2 -68 1 -52M10 -106C7 -90 5 -74 4 -60",
        {
          stroke: WINE,
          w: 1.8,
        },
      ),
    ),
    path("M-16.500 -106.500C-9 -98 9 -98 16.500 -106.500", { stroke: WINE, w: 4 }),
  );
}

const trumpetPitcher = () =>
  [
    trumpet("translate(68 143) rotate(-20) scale(.7)", "a"),
    trumpet("translate(93 143) rotate(21) scale(.76)", "b"),
    trumpet("translate(80 144) scale(.92)", "c"),
    ground(),
  ].join("");

function tropicalPitcher() {
  const leaf = "M22 146C6 104 10 42 58 14C66 60 54 112 22 146Z";
  const body = "M70 70C70 88 58 102 63 122C67 139 82 147 95 144C111 140 116 122 113 104C111 90 111 80 113 64Z";
  const ribs = steps(17, 0, 2 * Math.PI * (16 / 17)).map((angle) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return `M${xy([c * 17, s * 6])}L${xy([c * 25, s * 11.5])}`;
  });
  return [
    path(leaf, { fill: LEAF }),
    path("M22 146C22 100 30 50 58 14C66 60 54 112 22 146Z", { fill: FRESH }),
    path("M22 146C22 100 30 50 58 14", { stroke: INK, w: 2.4 }),
    path("M25 116C34 110 42 100 48 88M28 92C36 86 44 76 52 62M34 66C41 60 48 52 56 40", { stroke: LEAF, w: 2 }),
    path("M58 14C96 -4 146 24 142 88C140 128 126 150 98 143", { stroke: LEAF, w: 4.5 }),
    // Lid, hinged at the back of the mouth.
    path("M112 58C116 40 100 24 74 32C66 35 66 42 74 45C90 50 104 50 112 58Z", { fill: FRESH }),
    path("M112 58C104 50 90 50 74 45C84 40 104 42 112 58Z", { fill: WINE, opacity: 0.85 }),
    path(body, { fill: FRESH }),
    clipped(
      "body",
      body,
      path("M98 60C94 90 104 116 88 150H124V60Z", { fill: LEAF }),
      [
        [76, 92, 3.2],
        [72, 108, 4],
        [84, 104, 2.6],
        [78, 122, 3.4],
        [90, 118, 3],
        [87, 133, 3.6],
        [100, 100, 3.4],
        [104, 118, 3],
        [88, 88, 2.4],
        [99, 132, 2.4],
        [105, 86, 2.6],
      ]
        .map(([x, y, r]) => oval(x, y, r, r * 1.35, { fill: WINE, opacity: 0.7 }))
        .join(""),
    ),
    // The two fringed wings down the front.
    path("M82 80C80 100 74 116 80 140M91 80C90 102 86 118 91 141", { stroke: INK, w: 2, opacity: 0.55 }),
    group(
      "translate(92 66) rotate(-9)",
      oval(0, 0, 25, 11.5, { fill: BLUSH }),
      path(ribs.join(""), { stroke: WINE, w: 1.8 }),
      oval(0, 0, 17, 6, { fill: INK }),
    ),
  ].join("");
}

/** A sundew leaf: the stalk first, then the hairy blade, then the curl at the tip. */
function dewLeaf(blade: Curve, curl: Curve | null, options: DewLeaf) {
  const { width, hairs, reach, from = 0.38, sides = [1, -1], curlSide = 1 } = options;
  const line = curve(blade) + (curl ? curve(curl).replace(/^M[^C]+/, "") : "");
  return [
    tentacles(blade, hairs, reach, { range: [from, 0.98], sides }),
    // Only the outside of the curl has room for hairs.
    curl ? tentacles(curl, Math.round(hairs * 0.6), reach * 0.9, { range: [0.12, 1], sides: [curlSide] }) : "",
    path(line, { stroke: LEAF, w: width }),
    path(line, { stroke: FRESH, w: width * 0.45 }),
  ].join("");
}

type DewLeaf = { width: number; hairs: number; reach: number; from?: number; sides?: Side[]; curlSide?: Side };

const tropicalSundew = () =>
  [
    group(
      "translate(80 144) scale(.93) translate(-80 -144)",
      dewLeaf(
        [
          [80, 142],
          [62, 130],
          [42, 122],
          [16, 128],
        ],
        null,
        { width: 7, hairs: 8, reach: 12, sides: [-1] },
      ),
      dewLeaf(
        [
          [80, 142],
          [98, 130],
          [118, 122],
          [144, 128],
        ],
        null,
        { width: 7, hairs: 8, reach: 12, sides: [1] },
      ),
      dewLeaf(
        [
          [80, 142],
          [72, 108],
          [54, 84],
          [32, 74],
        ],
        [
          [32, 74],
          [14, 66],
          [6, 86],
          [20, 92],
        ],
        {
          width: 8.5,
          hairs: 9,
          reach: 12,
          from: 0.42,
          curlSide: -1,
        },
      ),
      dewLeaf(
        [
          [80, 142],
          [88, 110],
          [106, 86],
          [126, 76],
        ],
        [
          [126, 76],
          [144, 67],
          [154, 88],
          [139, 94],
        ],
        {
          width: 8.5,
          hairs: 9,
          reach: 12,
          from: 0.42,
        },
      ),
      dewLeaf(
        [
          [80, 142],
          [77, 108],
          [66, 76],
          [74, 42],
        ],
        [
          [74, 42],
          [80, 14],
          [112, 20],
          [101, 42],
        ],
        {
          width: 9.5,
          hairs: 11,
          reach: 13,
          from: 0.36,
        },
      ),
    ),
    ground(38),
  ].join("");

function forkedLeaf(stalk: Curve, forks: [Curve, Side][]) {
  return [
    // Full hairs outside the fork, and only near the tips inside it.
    ...forks.map(
      ([fork, outer]) =>
        tentacles(fork, 8, 10, { range: [0.2, 1], sides: [outer], drop: 2.3 }) +
        tentacles(fork, 3, 9, { range: [0.72, 1], sides: [outer === 1 ? -1 : 1], drop: 2.3 }),
    ),
    path(curve(stalk), { stroke: LEAF, w: 5 }),
    ...forks.map(([fork]) => path(curve(fork), { stroke: LEAF, w: 6 }) + path(curve(fork), { stroke: PALE, w: 2.2 })),
  ].join("");
}

const temperateSundew = () =>
  [
    forkedLeaf(
      [
        [78, 142],
        [72, 130],
        [60, 120],
        [44, 112],
      ],
      [
        [
          [
            [44, 112],
            [32, 106],
            [18, 104],
            [12, 86],
          ],
          -1,
        ],
        [
          [
            [44, 112],
            [36, 100],
            [32, 84],
            [40, 66],
          ],
          1,
        ],
      ],
    ),
    forkedLeaf(
      [
        [82, 142],
        [88, 130],
        [100, 120],
        [116, 112],
      ],
      [
        [
          [
            [116, 112],
            [128, 106],
            [142, 104],
            [148, 86],
          ],
          1,
        ],
        [
          [
            [116, 112],
            [124, 100],
            [128, 84],
            [120, 66],
          ],
          -1,
        ],
      ],
    ),
    forkedLeaf(
      [
        [80, 144],
        [80, 122],
        [80, 104],
        [80, 84],
      ],
      [
        [
          [
            [80, 84],
            [70, 66],
            [50, 58],
            [52, 20],
          ],
          -1,
        ],
        [
          [
            [80, 84],
            [90, 66],
            [110, 58],
            [108, 20],
          ],
          1,
        ],
      ],
    ),
    // A young leaf still unrolling, as they do in spring.
    path("M80 144C83 118 80 88 80 52C80 37 96 37 95 48C94 55 86 53 88 47", { stroke: FRESH, w: 5 }),
    ground(36),
  ].join("");

/** A fleshy, tongue-shaped butterwort leaf pointing up, with its pale edge rolled inwards. */
function tongueLeaf(angle: number, length: number, width: number, face: string, shade: string) {
  const w = width / 2;
  const at = (x: number, y: number) => xy([x * w, -y * length]);
  const outline = `M${at(-0.16, 0)}C${at(-0.6, 0.26)} ${at(-1.05, 0.5)} ${at(-0.98, 0.68)}C${at(-0.88, 0.86)} ${at(-0.34, 0.97)} ${at(0, 1)}C${at(0.34, 0.97)} ${at(0.88, 0.86)} ${at(0.98, 0.68)}C${at(1.05, 0.5)} ${at(0.6, 0.26)} ${at(0.16, 0)}Z`;
  const half = `M${at(0, 0)}C${at(0.25, 0.4)} ${at(0.15, 0.75)} ${at(0, 1)}C${at(0.34, 0.97)} ${at(0.88, 0.86)} ${at(0.98, 0.68)}C${at(1.05, 0.5)} ${at(0.6, 0.26)} ${at(0.16, 0)}Z`;
  return group(
    `rotate(${angle})`,
    path(outline, { fill: face }),
    path(half, { fill: shade, opacity: 0.55 }),
    path(outline, { stroke: PALE, w: 2.6 }),
  );
}

/** A gnat that landed on the glue. */
const gnat = (x: number, y: number, turn: number) =>
  group(
    `translate(${x} ${y}) rotate(${turn})`,
    oval(-1.9, 0.6, 1.1, 2.6, { fill: DEW, transform: "rotate(38)" }),
    oval(1.9, 0.6, 1.1, 2.6, { fill: DEW, transform: "rotate(-38)" }),
    oval(0, 0, 1.1, 2.3, { fill: INK }),
  );

/** Two short lobes on top, three longer ones below, and a spur behind: a Pinguicula flower. */
function butterwortFlower(transform: string) {
  const lobe = (angle: number, length: number, width: number) => {
    const w = width / 2;
    const at = (x: number, y: number) => xy([x * w, -y * length]);
    return path(
      `M0 0C${at(-0.45, 0.35)} ${at(-1.15, 0.7)} ${at(-0.85, 0.92)}C${at(-0.55, 1.06)} ${at(0.55, 1.06)} ${at(0.85, 0.92)}C${at(1.15, 0.7)} ${at(0.45, 0.35)} 0 0Z`,
      { fill: BLUSH, transform: `rotate(${angle})` },
    );
  };
  return group(
    transform,
    path("M2 -2C10 0 17 7 17 18", { stroke: WINE, w: 2.6 }),
    lobe(-26, 15, 13),
    lobe(26, 15, 13),
    lobe(-104, 20, 16),
    lobe(104, 20, 16),
    lobe(180, 24, 18),
    path("M0 -3C-5 -1 -5 6 0 12C5 6 5 -1 0 -3Z", { fill: DEW }),
    path("M0 1V8M-2.4 1L-4.6 6M2.4 1L4.6 6", { stroke: WINE, w: 1.3 }),
  );
}

function butterwort() {
  return [
    ground(50),
    group(
      "translate(76 110)",
      // Back of the star, then the sides, then the leaves that lie towards us.
      tongueLeaf(38, 44, 24, LEAF, INK),
      tongueLeaf(-52, 46, 24, LEAF, INK),
      tongueLeaf(-17, 72, 27, FRESH, LEAF),
      tongueLeaf(76, 60, 27, FRESH, LEAF),
      tongueLeaf(-82, 60, 27, FRESH, LEAF),
      tongueLeaf(-140, 36, 26, LEAF, INK),
      tongueLeaf(118, 46, 27, LEAF, INK),
      tongueLeaf(163, 37, 29, FRESH, LEAF),
      tongueLeaf(-108, 42, 25, FRESH, LEAF),
    ),
    path("M81 106C84 74 92 40 112 27C120 22 126 27 124 36", { stroke: INK, w: 2.6 }),
    // Young leaves still standing up and folded.
    group("translate(76 110)", tongueLeaf(20, 30, 15, FRESH, LEAF), tongueLeaf(-8, 36, 14, PALE, FRESH)),
    butterwortFlower("translate(123 40) rotate(7)"),
    gnat(60, 62, 20),
    gnat(34, 101, 70),
    gnat(112, 97, -60),
    gnat(86, 134, 10),
    ...(
      [
        [55, 50],
        [63, 76],
        [45, 107],
        [24, 104],
        [122, 101],
        [103, 104],
        [80, 128],
        [52, 118],
      ] as const
    ).map(([x, y]) => dot(x, y, 1.2, { fill: DEW })),
  ].join("");
}

function sunPitcherTube(transform: string, id: string) {
  const tube =
    "M-4 0C-6 -18 -17 -30 -15 -48C-14 -58 -22 -66 -26 -80C-14 -66 -6 -58 0 -50C6 -58 14 -66 26 -80C22 -66 14 -58 15 -48C17 -30 6 -18 4 0Z";
  const face = "M0 -48C-12 -58 -32 -72 -28 -94C-25 -110 -8 -114 0 -126C8 -114 25 -110 28 -94C32 -72 12 -58 0 -48Z";
  return group(
    transform,
    path(face, { fill: PALE }),
    clipped(
      `${id}-face`,
      face,
      path("M0 -48C-9 -64 -10 -86 0 -122C10 -86 9 -64 0 -48Z", { fill: FRESH }),
      path("M0 -44C-14 -58 -10 -74 0 -78C10 -74 14 -58 0 -44Z", { fill: LEAF }),
      path("M0 -56V-120M0 -70C-8 -80 -14 -88 -18 -102M0 -70C8 -80 14 -88 18 -102", { stroke: LEAF, w: 1.6 }),
    ),
    path(tube, { fill: FRESH }),
    clipped(`${id}-tube`, tube, path("M1 0C4 -20 6 -36 0 -50L30 -84V0Z", { fill: LEAF })),
    path("M0 -50C-1 -34 -1 -18 0 -4", { stroke: INK, w: 2 }),
    path(face, { stroke: WINE, w: 3.2 }),
    // The nectar spoon.
    path("M0 -122C-1 -128 -8 -129 -8 -135C-8 -142 -2 -142 0 -146C2 -142 8 -142 8 -135C8 -129 1 -128 0 -122Z", {
      fill: WINE,
    }),
    path("M-3.500 -135C-2 -138 2 -138 3.500 -135", { stroke: BLUSH, w: 1.8 }),
  );
}

const sunPitcher = () =>
  [
    sunPitcherTube("translate(64 143) rotate(-24) scale(.66)", "a"),
    sunPitcherTube("translate(97 143) rotate(25) scale(.7)", "b"),
    sunPitcherTube("translate(80 144) scale(.9)", "c"),
    ground(42),
  ].join("");

function albanyPitcher() {
  const lip: Curve = [
    [39, 68],
    [46, 100],
    [114, 100],
    [121, 68],
  ];
  const lipBack = `${xy(lip[3])}C${xy(lip[2])} ${xy(lip[1])} ${xy(lip[0])}Z`;
  const body = `M39 68C30 98 42 134 80 144C118 134 130 98 ${lipBack}`;
  const lid = "M39 60C32 28 58 12 80 12C102 12 128 28 121 60C108 50 95 47 80 47C65 47 52 50 39 60Z";
  const claws = steps(11, 0.06, 0.94).map((t) => {
    const { x, y, nx, ny } = along(lip, t);
    return `M${xy([x + nx * 8, y + ny * 8])}L${xy([x - nx * 5, y - ny * 5])}`;
  });
  const fringe = steps(13, 0.06, 0.94).map((t) => {
    const { x, y, nx, ny } = along(
      [
        [40, 58],
        [28, -2],
        [132, -2],
        [120, 58],
      ],
      t,
    );
    return `M${xy([x - nx * 4, y - ny * 4])}L${xy([x + nx * 7, y + ny * 7])}`;
  });
  return [
    path("M54 142C36 142 18 128 12 102C34 102 52 120 54 142Z", { fill: LEAF }),
    path("M54 142C46 126 32 112 12 102", { stroke: INK, w: 2 }),
    path("M106 142C124 142 142 128 148 102C126 102 108 120 106 142Z", { fill: LEAF }),
    path("M106 142C114 126 128 112 148 102", { stroke: INK, w: 2 }),
    path(fringe.join(""), { stroke: LEAF, w: 2.2 }),
    path(lid, { fill: FRESH }),
    clipped(
      "lid",
      lid,
      path(
        "M80 48V8M66 50C62 34 58 24 48 12M94 50C98 34 102 24 112 12M53 54C46 42 40 36 28 30M107 54C114 42 120 36 132 30",
        {
          stroke: WINE,
          w: 7,
        },
      ),
      path("M73 44C71 34 69 27 65 21M87 44C89 34 91 27 95 21M59 47C55 38 51 33 45 28M101 47C105 38 109 33 115 28", {
        stroke: DEW,
        w: 3.4,
      }),
    ),
    path(`M39 60C52 50 65 47 80 47C95 47 108 50 121 60L${lipBack}`, { fill: INK }),
    path(body, { fill: FRESH }),
    clipped(
      "body",
      body,
      path("M94 80C100 110 94 130 80 146H130V64Z", { fill: LEAF }),
      path("M55 96C54 114 60 130 70 140M105 96C106 114 100 130 90 140", { stroke: INK, w: 2, opacity: 0.4 }),
    ),
    path("M80 94C89 108 88 128 80 142C72 128 71 108 80 94Z", { fill: PALE }),
    path("M71 111L63 108M71 120L63 120M73 129L66 132M89 111L97 108M89 120L97 120M87 129L94 132", { stroke: INK, w: 2 }),
    path(claws.join(""), { stroke: WINE, w: 8.4 }),
    path(claws.join(""), { stroke: BLUSH, w: 4.2 }),
    ground(34),
  ].join("");
}

function soilMix() {
  const mound = "M43 88C46 66 62 54 80 54C98 54 114 66 117 88Z";
  const pot = "M46 98H114L105 142C104 146 102 148 98 148H62C58 148 56 146 55 142Z";
  const flecks: [number, number, number, string][] = [
    [54, 77, 3.4, DEW],
    [62, 64, 2.6, BLUSH],
    [66, 78, 4, DEW],
    [78, 60, 3.6, DEW],
    [82, 74, 2.6, FRESH],
    [94, 80, 3.8, DEW],
    [104, 72, 2.8, BLUSH],
    [109, 82, 3, DEW],
    [58, 84, 2, FRESH],
    [74, 84, 2.2, BLUSH],
    [92, 64, 2.2, DEW],
    [50, 86, 2.2, BLUSH],
  ];
  return [
    // A trowel, blade first into the mix.
    group(
      "translate(97 50) rotate(24)",
      path("M-12 -14C-14 6 -7 20 0 30C7 20 14 6 12 -14C5 -19 -5 -19 -12 -14Z", { fill: LEAF }),
      path("M0 -17.500C5 -17.500 9 -16 12 -14C14 6 7 20 0 30Z", { fill: INK, opacity: 0.35 }),
      path("M0 -14V-24", { stroke: INK, w: 4.6 }),
      path("M0 -27V-42", { stroke: WINE, w: 12 }),
      path("M-2.500 -28V-41", { stroke: BLUSH, w: 3 }),
    ),
    path(mound, { fill: INK }),
    ...flecks.map(([x, y, r, fill], index) =>
      oval(x, y, r * 1.2, r, { fill, transform: `rotate(${(index * 47) % 180} ${x} ${y})` }),
    ),
    path(pot, { fill: BLUSH }),
    path("M88 98H114L105 142C104 146 102 148 98 148H84C90 134 91 114 88 98Z", { fill: WINE, opacity: 0.45 }),
    path("M40 86H120V100H40Z", { fill: BLUSH, stroke: BLUSH, w: 5 }),
    path("M92 86H120V100H92Z", { fill: WINE, opacity: 0.45, stroke: WINE, w: 0.1 }),
    path("M43 88H84", { stroke: DEW, w: 2.6, opacity: 0.7 }),
    path("M50 104H112", { stroke: WINE, w: 3, opacity: 0.35 }),
  ].join("");
}

export const PLANTS: Record<string, () => string> = {
  "venus-flytrap": venusFlytrap,
  "trumpet-pitcher": trumpetPitcher,
  "tropical-pitcher": tropicalPitcher,
  "tropical-sundew": tropicalSundew,
  "temperate-sundew": temperateSundew,
  butterwort,
  "sun-pitcher": sunPitcher,
  "albany-pitcher": albanyPitcher,
  "soil-mix": soilMix,
};

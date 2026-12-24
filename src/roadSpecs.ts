// Calibration values, not published measurements. Rear/mid-engine cars carry
// more load on the driven axle. A road-speed governor can be switched off;
// the redline and all forces still apply. No target time is used by the solver.
export type ChassisSpec={
  front?:number; launch?:number; efficiency?:number; governor?:number
  roadDrag?:number; shiftAt?:number; grip?:number; spoolTime?:number; upshift?:number
}
export const roadSpecs:Record<number,ChassisSpec>={
  0:{front:.50,launch:.72,efficiency:.93,roadDrag:1.2},
  1:{governor:257,upshift:.14,launch:.56,spoolTime:.85,grip:1.04},
  2:{front:.535,governor:249,grip:1.04,launch:.56},
  3:{front:.50,launch:.72,efficiency:.93,roadDrag:1.18},
  4:{launch:.6},
  5:{front:.53,governor:270,grip:1.07,launch:.58},
  6:{front:.56,launch:.56,efficiency:.925,shiftAt:.94,spoolTime:.52,upshift:.122,roadDrag:1.095},
  7:{front:.5,roadDrag:1.22,upshift:.135,spoolTime:.82},
  8:{front:.59,launch:.67,efficiency:.9,governor:233,spoolTime:.62,upshift:.13},
  9:{front:.56,launch:.68,efficiency:.91,shiftAt:.94,spoolTime:.62,upshift:.122,roadDrag:1.12},
  10:{front:.5,roadDrag:1.305,upshift:.135},
  11:{front:.59,launch:.66,efficiency:.88,upshift:.15,roadDrag:1.15},
  12:{front:.45,grip:.87},13:{front:.46,grip:.78},
  14:{front:.46,grip:.9},15:{front:.46,grip:.85},
  16:{roadDrag:1.13,launch:.56},
  17:{front:.43,launch:.65,roadDrag:1.395,upshift:.15,spoolTime:.8},
  18:{front:.42,launch:.64,roadDrag:1.335},
  19:{front:.63,launch:.74,roadDrag:1.09},
  20:{front:.55,launch:.62,roadDrag:1,upshift:.13,spoolTime:.74},
  21:{front:.52,efficiency:.88},
  22:{front:.5,launch:.64,efficiency:.935,roadDrag:1.18},
  23:{front:.58,launch:.68,efficiency:.89,roadDrag:1.32,spoolTime:.73,upshift:.135},
  24:{front:.59,launch:.66,efficiency:.92,shiftAt:.98,roadDrag:1.21,spoolTime:.56,upshift:.12},
  25:{front:.58,launch:.67,efficiency:.89,roadDrag:1.08,spoolTime:.79,upshift:.14},
  26:{front:.52,roadDrag:1.08},
  27:{front:.51,governor:250},
  28:{front:.385,launch:.6,roadDrag:1.04},
  29:{front:.41,grip:1.06},
  30:{front:.425,grip:1.04,launch:.6},
  31:{front:.415,efficiency:.84,launch:.39,upshift:.31,roadDrag:.965},
  32:{front:.42,efficiency:.865,roadDrag:1.05},
  33:{front:.42,efficiency:.9,launch:.65,roadDrag:1.08},
  34:{front:.53,efficiency:.86,roadDrag:1.08},
  35:{front:.49,efficiency:.81,launch:.36,upshift:.4,roadDrag:.92},
  36:{front:.55,efficiency:.86,roadDrag:1.36},
  37:{front:.43,grip:1.07,launch:.66,efficiency:.92},
  38:{front:.51,efficiency:.83},
  39:{front:.56,efficiency:.77,roadDrag:1.31},
  40:{front:.56,efficiency:.85},
  41:{front:.49,grip:1.04,launch:.55,roadDrag:1.21},
  42:{front:.57,efficiency:.87,roadDrag:1.21},
  43:{front:.56,efficiency:.79},
  44:{front:.51,roadDrag:1.08},
  45:{front:.54,grip:1.09,launch:.58,roadDrag:1.07},
  46:{front:.46,roadDrag:.87}
}

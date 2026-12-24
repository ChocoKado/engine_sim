import type {Car,Setup} from './data.ts'

type Preset=Pick<Setup,'drive'|'bov'|'twoStep'|'antiLag'|'pipe'|'ecu'|'flywheel'|'clutch'|'launchRpm'|
  'boost'|'exhaust'|'cam'|'fuel'|'timing'|'size'|'damage'>
type Spec=Omit<Car,'allowed'|'driverKg'|'crr'|'cylinders'|'stock'|'sprite'|'paint'> & {
  stock:Omit<Setup,keyof Preset> & Partial<Preset>
}

const colors:Record<string,string>={
  Mitsubishi:'#ff6558',BMW:'#68baff',Porsche:'#f4c675',Ferrari:'#ff555b',
  Lamborghini:'#b4e366','Mercedes-Benz':'#c9dce7',Chevrolet:'#f9b856',
  Dodge:'#ff6868',Pontiac:'#eb778f',Cadillac:'#edd391'
}

// Factory IDs are stable across regions. Manufacturer ratings guide the
// simulated breathing maps, not the other way round. Period gross ratings,
// gearsets and track configurations are approximations for gameplay.
export function addClassics(brands:{name:string;color:string;models:Car[]}[],standard:Preset,upgrades:()=>Car['allowed']){
  function add(make:string,spec:Spec){
    let brand=brands.find(item=>item.name===make)
    if(!brand){
      brand={name:make,color:colors[make],models:[]}
      brands.push(brand)
    }
    brand.models.push({...spec,name:make+' '+spec.name,cylinders:spec.order.length,driverKg:75,
      sprite:spec.id,paint:spec.id,crr:.013,allowed:upgrades(),stock:{...standard,...spec.stock}})
  }

  // Japan
  add('Toyota',{
    id:16,name:'Sprinter Trueno',series:'AE86',code:'4A-GE',family:'I4',voice:0,price:7400,
    referenceHp:128,referenceNm:149,redline:7700,idle:840,inertia:0.16,clutchNm:185,
    stock:{bore:81,stroke:77,compression:9.4,induction:'na'},
    mass:940,cd:0.36,area:1.78,radius:0.28,gears:[3.587,2.022,1.384,1,0.861],final:4.3,
    order:[1,3,4,2],
    ve:[[0,0.518],[1800,0.647],[3500,0.791],[4300,0.849],[5200,0.906],[5900,0.889],[6600,0.857],[7700,0.716]]
  })
  add('Toyota',{
    id:17,name:'MR2 Turbo',series:'SW20',code:'3S-GTE',family:'I4',voice:0,price:11800,
    referenceHp:242,referenceNm:304,redline:7200,idle:825,inertia:0.222,clutchNm:375,
    stock:{bore:86,stroke:86,compression:8.5,induction:'turbo',boost:0.9,size:0.43},
    mass:1260,cd:0.31,area:1.8,radius:0.304,gears:[3.23,1.913,1.258,0.918,0.731],final:4.285,
    order:[1,3,4,2],
    ve:[[0,0.575],[1400,0.719],[2700,0.806],[3300,0.9],[4000,0.893],[5000,0.825],[6000,0.816],[7200,0.669]]
  })
  add('Honda',{
    id:18,name:'NSX',series:'NA1',code:'C30A',family:'V6',voice:12,price:19900,
    referenceHp:276,referenceNm:294,redline:8000,idle:850,inertia:0.245,clutchNm:360,
    stock:{bore:90,stroke:78,compression:10.2,induction:'na'},
    mass:1350,cd:0.32,area:1.78,radius:0.318,gears:[3.071,1.952,1.4,1.033,0.771],final:4.062,
    order:[1,4,2,5,3,6],
    ve:[[0,0.53],[1900,0.662],[3700,0.811],[4500,0.873],[5400,0.931],[6350,0.91],[7300,0.876],[8000,0.767]]
  })
  add('Honda',{
    id:19,name:'Civic Type R',series:'EK9',code:'B16B',family:'I4',voice:0,price:9400,
    referenceHp:182,referenceNm:160,redline:8600,idle:890,inertia:0.153,clutchNm:195,
    stock:{bore:81,stroke:77.4,compression:10.8,induction:'na',drive:'FWD',launchRpm:4500},
    mass:1050,cd:0.34,area:1.91,radius:0.292,gears:[3.23,2.105,1.458,1.107,0.848],final:4.4,
    order:[1,3,4,2],
    ve:[[0,0.586],[2600,0.732],[5100,0.841],[6200,0.87],[7500,0.951],[7850,0.944],[8200,0.948],[8600,0.856]]
  })
  add('Nissan',{
    id:20,name:'Silvia Spec-R',series:'S15',code:'SR20DET',family:'I4',voice:0,price:12900,
    referenceHp:247,referenceNm:275,redline:7500,idle:840,inertia:0.204,clutchNm:340,
    stock:{bore:86,stroke:86,compression:8.5,induction:'turbo',boost:0.75,size:0.46},
    mass:1240,cd:0.32,area:1.85,radius:0.316,gears:[3.626,2.2,1.541,1.213,1,0.767],final:3.692,
    order:[1,3,4,2],
    ve:[[0,0.528],[1700,0.66],[3300,0.697],[4000,0.769],[4800,0.832],[5600,0.824],[6400,0.841],[7500,0.706]]
  })
  add('Nissan',{
    id:21,name:'Fairlady 240Z',series:'S30',code:'L24',family:'I6',voice:4,price:12000,
    referenceHp:148,referenceNm:206,redline:7000,idle:780,inertia:0.26,clutchNm:255,
    stock:{bore:83,stroke:73.7,compression:8.8,induction:'na'},
    mass:1050,cd:0.46,area:1.77,radius:0.313,gears:[3.321,2.077,1.308,1,0.864],final:3.9,
    order:[1,5,3,6,2,4],
    ve:[[0,0.487],[1700,0.609],[3300,0.742],[4000,0.796],[4800,0.849],[5200,0.823],[5600,0.784],[7000,0.618]]
  })
  add('Mazda',{
    id:22,name:'MX-5',series:'NA',code:'B6-ZE',family:'I4',voice:0,price:5600,
    referenceHp:116,referenceNm:136,redline:7200,idle:850,inertia:0.165,clutchNm:165,
    stock:{bore:78,stroke:83.6,compression:9.4,induction:'na'},
    mass:955,cd:0.38,area:1.72,radius:0.289,gears:[3.136,1.888,1.33,1,0.814],final:4.3,
    order:[1,3,4,2],
    ve:[[0,0.474],[1900,0.592],[3700,0.725],[4600,0.782],[5500,0.835],[6000,0.823],[6500,0.795],[7200,0.694]]
  })
  add('Subaru',{
    id:23,name:'Impreza 22B STI',series:'GC8',code:'EJ22G',family:'H4',voice:8,price:22300,
    referenceHp:276,referenceNm:363,redline:7900,idle:875,inertia:0.241,clutchNm:445,
    stock:{bore:96.9,stroke:75,compression:8,induction:'turbo',boost:1,size:0.4,drive:'AWD'},
    mass:1270,cd:0.36,area:2.02,radius:0.317,gears:[3.083,2.062,1.545,1.151,0.825],final:4.444,
    order:[1,3,2,4],
    ve:[[0,0.58],[1225,0.725],[2200,0.87],[2700,0.993],[3200,1.026],[5000,0.826],[6000,0.808],[7900,0.618]]
  })
  add('Mitsubishi',{
    id:24,name:'Lancer Evolution VI',series:'CP9A',code:'4G63T',family:'I4',voice:0,price:15400,
    referenceHp:276,referenceNm:373,redline:7600,idle:875,inertia:0.248,clutchNm:460,
    stock:{bore:85,stroke:88,compression:8.8,induction:'turbo',boost:1.15,size:0.34,drive:'AWD'},
    mass:1360,cd:0.35,area:2.03,radius:0.316,gears:[2.785,1.95,1.407,1.031,0.761],final:4.529,
    order:[1,3,4,2],
    ve:[[0,0.698],[1225,0.872],[2000,1.063],[2500,1.203],[3000,1.231],[4020,0.925],[5020,0.86],[6500,0.78],[7600,0.659]]
  })
  add('Mitsubishi',{
    id:25,name:'3000GT VR-4',series:'Z16A',code:'6G72TT',family:'V6',voice:12,price:15100,
    referenceHp:320,referenceNm:427,redline:7000,idle:790,inertia:0.306,clutchNm:525,
    stock:{bore:91.1,stroke:76,compression:8,induction:'twin',boost:0.85,size:0.27,drive:'AWD'},
    mass:1710,cd:0.33,area:1.92,radius:0.321,gears:[3.266,1.904,1.241,0.918,0.733,0.589],final:3.869,
    order:[1,2,3,4,5,6],
    ve:[[0,0.509],[1140,0.636],[1700,0.776],[2100,0.863],[2500,0.874],[4250,0.762],[6000,0.767],[7000,0.645]]
  })
  // Europe
  add('BMW',{
    id:26,name:'M3',series:'E30',code:'S14B23',family:'I4',voice:0,price:14700,
    referenceHp:197,referenceNm:240,redline:7300,idle:870,inertia:0.232,clutchNm:295,
    stock:{bore:93.4,stroke:84,compression:10.5,induction:'na'},
    mass:1200,cd:0.33,area:1.91,radius:0.301,gears:[3.717,2.403,1.766,1.263,1],final:3.25,
    order:[1,3,4,2],
    ve:[[0,0.554],[1700,0.692],[3200,0.847],[3900,0.909],[4750,0.969],[5750,0.925],[6750,0.868],[7300,0.766]]
  })
  add('BMW',{
    id:27,name:'M3',series:'E46',code:'S54B32',family:'I6',voice:4,price:16800,
    referenceHp:338,referenceNm:365,redline:8000,idle:850,inertia:0.29,clutchNm:450,
    stock:{bore:87,stroke:91,compression:11.5,induction:'na'},
    mass:1495,cd:0.32,area:2.03,radius:0.327,gears:[4.227,2.528,1.669,1.226,1,0.828],final:3.62,
    order:[1,5,3,6,2,4],
    ve:[[0,0.582],[1700,0.727],[3300,0.889],[4100,0.957],[4900,1.021],[6400,0.969],[7900,0.903],[8000,0.775]]
  })
  add('Porsche',{
    id:28,name:'911 Turbo',series:'930',code:'930/60',family:'H6',voice:8,price:27100,
    referenceHp:296,referenceNm:412,redline:6700,idle:930,inertia:0.294,clutchNm:505,
    stock:{bore:97,stroke:74.4,compression:7,induction:'turbo',boost:0.8,size:0.69},
    mass:1300,cd:0.4,area:1.8,radius:0.316,gears:[2.25,1.304,0.893,0.656],final:4.222,
    order:[1,6,2,4,3,5],
    ve:[[0,0.517],[1400,0.646],[2700,0.743],[3300,0.841],[4000,0.851],[4750,0.765],[5500,0.73],[6700,0.575]]
  })
  add('Porsche',{
    id:29,name:'Carrera GT',series:'980',code:'M80/01',family:'V10',voice:13,price:45100,
    referenceHp:603,referenceNm:590,redline:8400,idle:1080,inertia:0.207,clutchNm:725,
    stock:{bore:98,stroke:76,compression:12,induction:'na',launchRpm:4500},
    mass:1380,cd:0.39,area:1.91,radius:0.353,gears:[3.2,1.87,1.36,1.098,0.917,0.753],final:4.44,
    order:[1,6,3,8,5,10,4,9,2,7],
    ve:[[0,0.529],[2000,0.661],[3900,0.811],[4800,0.872],[5750,0.93],[6900,0.91],[8000,0.874],[8400,0.788]]
  })
  add('Ferrari',{
    id:30,name:'F40',series:'Tipo F120',code:'F120A',family:'V8',voice:14,price:42500,
    referenceHp:471,referenceNm:577,redline:7750,idle:1070,inertia:0.225,clutchNm:710,
    stock:{bore:82,stroke:69.5,compression:7.7,induction:'twin',boost:1.1,size:0.57},
    mass:1254,cd:0.34,area:1.86,radius:0.335,gears:[2.769,1.722,1.227,0.962,0.767],final:3.933,
    order:[1,5,3,7,4,8,2,6],
    ve:[[0,0.765],[1420,0.956],[2700,0.925],[3300,0.965],[4000,1.031],[5500,0.947],[7000,0.87],[7750,0.749]]
  })
  add('Ferrari',{
    id:31,name:'Testarossa',series:'Tipo F110',code:'F113A',family:'H12',voice:13,price:28800,
    referenceHp:385,referenceNm:490,redline:6800,idle:980,inertia:0.338,clutchNm:605,
    stock:{bore:82,stroke:78,compression:9.3,induction:'na'},
    mass:1506,cd:0.36,area:1.95,radius:0.334,gears:[3.077,2.12,1.565,1.241,0.918],final:3.21,
    order:[1,9,5,12,3,8,6,10,2,7,4,11],
    ve:[[0,0.547],[1600,0.684],[3100,0.833],[3700,0.893],[4500,0.951],[5400,0.918],[6300,0.867],[6800,0.763]]
  })
  add('Lamborghini',{
    id:32,name:'Countach',series:'LP5000 QV',code:'L507',family:'V12',voice:13,price:34200,
    referenceHp:449,referenceNm:500,redline:7500,idle:980,inertia:0.351,clutchNm:615,
    stock:{bore:85.5,stroke:75,compression:9.5,induction:'na'},
    mass:1490,cd:0.42,area:1.82,radius:0.33,gears:[2.42,1.61,1.18,0.89,0.71],final:4.09,
    order:[1,7,4,10,2,8,6,12,3,9,5,11],
    ve:[[0,0.532],[1800,0.665],[3500,0.812],[4300,0.87],[5200,0.928],[6100,0.906],[7000,0.869],[7500,0.773]]
  })
  add('Lamborghini',{
    id:33,name:'Diablo VT',series:'5.7',code:'L522',family:'V12',voice:13,price:35200,
    referenceHp:485,referenceNm:580,redline:7500,idle:925,inertia:0.36,clutchNm:715,
    stock:{bore:87,stroke:80,compression:10,induction:'na',drive:'AWD'},
    mass:1625,cd:0.31,area:1.92,radius:0.337,gears:[2.31,1.52,1.12,0.88,0.676],final:4.09,
    order:[1,7,4,10,2,8,6,12,3,9,5,11],
    ve:[[0,0.548],[1800,0.685],[3500,0.838],[4300,0.901],[5200,0.961],[6100,0.911],[7000,0.845],[7500,0.753]]
  })
  add('Mercedes-Benz',{
    id:34,name:'190 E Evo II',series:'W201',code:'M102.992',family:'I4',voice:0,price:19600,
    referenceHp:232,referenceNm:245,redline:7700,idle:960,inertia:0.228,clutchNm:300,
    stock:{bore:97.3,stroke:82.8,compression:10.5,induction:'na'},
    mass:1340,cd:0.29,area:1.93,radius:0.31,gears:[4.08,2.52,1.77,1.26,1],final:3.46,
    order:[1,3,4,2],
    ve:[[0,0.531],[1800,0.664],[3400,0.81],[4200,0.871],[5000,0.929],[6100,0.92],[7200,0.897],[7700,0.801]]
  })
  add('Mercedes-Benz',{
    id:35,name:'300 SL Gullwing',series:'W198',code:'M198',family:'I6',voice:4,price:33200,
    referenceHp:212,referenceNm:275,redline:6500,idle:790,inertia:0.354,clutchNm:340,
    stock:{bore:85,stroke:88,compression:8.55,induction:'na'},
    mass:1295,cd:0.376,area:1.89,radius:0.342,gears:[3.34,1.97,1.39,1],final:3.64,
    order:[1,5,3,6,2,4],
    ve:[[0,0.522],[1600,0.653],[3100,0.798],[3800,0.857],[4600,0.913],[5200,0.904],[5800,0.88],[6500,0.754]]
  })
  // United States
  add('Ford',{
    id:36,name:'Mustang Boss 302',series:'1969',code:'Boss 302',family:'V8',voice:2,price:18700,
    referenceHp:290,referenceNm:393,redline:6500,idle:840,inertia:0.417,clutchNm:485,
    stock:{bore:101.6,stroke:76.2,compression:10.5,induction:'na'},
    mass:1460,cd:0.45,area:2.03,radius:0.334,gears:[2.32,1.69,1.29,1],final:3.5,
    order:[1,5,4,2,6,3,7,8],
    ve:[[0,0.486],[1500,0.608],[2900,0.654],[3600,0.703],[4300,0.748],[5050,0.726],[5800,0.693],[6500,0.596]]
  })
  add('Ford',{
    id:37,name:'GT',series:'2005',code:'Modular 5.4',family:'V8',voice:5,price:31800,
    referenceHp:550,referenceNm:678,redline:6500,idle:810,inertia:0.41,clutchNm:835,
    stock:{bore:90.2,stroke:105.8,compression:8.4,induction:'screw',boost:0.85,size:0.54},
    mass:1581,cd:0.39,area:1.92,radius:0.356,gears:[2.61,1.71,1.23,0.94,0.77,0.63],final:3.36,
    order:[1,3,7,2,6,5,4,8],
    ve:[[0,0.562],[1300,0.702],[2600,0.73],[3100,0.775],[3750,0.815],[5100,0.786],[6410,0.757],[6500,0.65]]
  })
  add('Chevrolet',{
    id:38,name:'Corvette Stingray',series:'C3 LT-1',code:'LT-1 350',family:'V8',voice:2,price:19400,
    referenceHp:370,referenceNm:515,redline:6500,idle:840,inertia:0.434,clutchNm:635,
    stock:{bore:101.6,stroke:88.39,compression:11,induction:'na'},
    mass:1510,cd:0.44,area:1.93,radius:0.338,gears:[2.2,1.64,1.28,1],final:3.7,
    order:[1,8,4,3,6,5,7,2],
    ve:[[0,0.539],[1400,0.674],[2700,0.724],[3300,0.779],[4000,0.83],[5000,0.788],[6000,0.735],[6500,0.65]]
  })
  add('Chevrolet',{
    id:39,name:'Camaro Z/28',series:'1969',code:'DZ 302',family:'V8',voice:2,price:15900,
    referenceHp:290,referenceNm:393,redline:7000,idle:875,inertia:0.407,clutchNm:485,
    stock:{bore:101.6,stroke:76.2,compression:11,induction:'na'},
    mass:1490,cd:0.44,area:2.04,radius:0.331,gears:[2.52,1.88,1.46,1],final:3.73,
    order:[1,8,4,3,6,5,7,2],
    ve:[[0,0.482],[1500,0.603],[2900,0.646],[3500,0.694],[4200,0.738],[5000,0.717],[5800,0.685],[7000,0.557]]
  })
  add('Dodge',{
    id:40,name:'Charger R/T',series:'1969',code:'440 Magnum',family:'V8',voice:2,price:20700,
    referenceHp:375,referenceNm:651,redline:5300,idle:710,inertia:0.592,clutchNm:800,
    stock:{bore:109.73,stroke:95.25,compression:10.1,induction:'na',launchRpm:2700},
    mass:1770,cd:0.48,area:2.21,radius:0.347,gears:[2.66,1.91,1.39,1],final:3.54,
    order:[1,8,4,3,6,5,7,2],
    ve:[[0,0.554],[1100,0.693],[2200,0.742],[2700,0.798],[3200,0.849],[3900,0.818],[4600,0.774],[5300,0.645]]
  })
  add('Dodge',{
    id:41,name:'Viper GTS',series:'1996',code:'Viper 8.0',family:'V10',voice:13,price:23200,
    referenceHp:450,referenceNm:664,redline:6000,idle:740,inertia:0.534,clutchNm:815,
    stock:{bore:101.6,stroke:98.55,compression:9.6,induction:'na',launchRpm:2700},
    mass:1531,cd:0.35,area:1.99,radius:0.337,gears:[2.66,1.78,1.3,1,0.74,0.5],final:3.07,
    order:[1,10,9,4,3,6,5,8,7,2],
    ve:[[0,0.521],[1300,0.651],[2500,0.699],[3100,0.753],[3700,0.802],[4450,0.793],[5200,0.764],[6000,0.645]]
  })
  add('Pontiac',{
    id:42,name:'Firebird Trans Am',series:'SD-455',code:'SD-455',family:'V8',voice:2,price:18000,
    referenceHp:290,referenceNm:535,redline:5500,idle:765,inertia:0.564,clutchNm:660,
    stock:{bore:105.46,stroke:106.93,compression:8.4,induction:'na',launchRpm:2700},
    mass:1755,cd:0.43,area:2.1,radius:0.335,gears:[2.2,1.64,1.28,1],final:3.73,
    order:[1,8,4,3,6,5,7,2],
    ve:[[0,0.475],[1300,0.594],[2400,0.64],[3000,0.689],[3600,0.735],[3810,0.732],[4000,0.713],[4700,0.602],[5500,0.532]]
  })
  add('Pontiac',{
    id:43,name:'GTO',series:'1966',code:'389 Tri-Power',family:'V8',voice:2,price:17800,
    referenceHp:360,referenceNm:575,redline:5600,idle:760,inertia:0.521,clutchNm:705,
    stock:{bore:103.19,stroke:95.25,compression:10.75,induction:'na',launchRpm:2700},
    mass:1610,cd:0.48,area:2.16,radius:0.342,gears:[2.52,1.88,1.46,1],final:3.55,
    order:[1,8,4,3,6,5,7,2],
    ve:[[0,0.544],[1300,0.68],[2400,0.73],[3000,0.785],[3600,0.837],[4400,0.795],[5200,0.741],[5600,0.651]]
  })
  add('Chevrolet',{
    id:44,name:'Corvette ZR-1',series:'C4',code:'LT5',family:'V8',voice:5,price:22100,
    referenceHp:375,referenceNm:502,redline:7000,idle:810,inertia:0.361,clutchNm:615,
    stock:{bore:99,stroke:93,compression:11,induction:'na'},
    mass:1575,cd:0.34,area:1.9,radius:0.331,gears:[2.68,1.8,1.29,1,0.75,0.5],final:3.45,
    order:[1,8,4,3,6,5,7,2],
    ve:[[0,0.527],[1700,0.659],[3300,0.713],[4000,0.768],[4800,0.82],[5300,0.8],[5800,0.768],[7000,0.63]]
  })
  add('Cadillac',{
    id:45,name:'CTS-V',series:'Gen II',code:'LSA',family:'V8',voice:5,price:21300,
    referenceHp:556,referenceNm:747,redline:6200,idle:730,inertia:0.443,clutchNm:920,
    stock:{bore:103.25,stroke:92,compression:9.1,induction:'roots',boost:0.65,size:0.54},
    mass:1928,cd:0.35,area:2.29,radius:0.338,gears:[2.66,1.78,1.3,1,0.8,0.63],final:3.73,
    order:[1,8,7,2,6,5,4,3],
    ve:[[0,0.59],[1300,0.737],[2600,0.769],[3200,0.818],[3800,0.859],[4950,0.805],[6100,0.751],[6200,0.643]]
  })
  // LMDh prototype — the dyno rating includes electric assistance.
  add('Cadillac',{
    id:46,name:'V-Series.R',series:'LMDh',code:'LMC55R',family:'V8',voice:14,price:44900,
    referenceHp:670,referenceNm:660,redline:8800,idle:1750,inertia:0.197,clutchNm:810,
    stock:{bore:104.25,stroke:80.5,compression:12.5,induction:'na',launchRpm:4500},
    mass:1060,cd:0.54,area:1.88,radius:0.355,gears:[3.28,2.39,1.855,1.518,1.305,1.133,1],final:3.59,
    order:[1,5,4,8,6,3,7,2],ersKw:50,ersKj:1350,electricStartKmh:60,cl:2.1,tireGrip:1.6,
    ve:[[0,0.484],[2100,0.605],[3900,0.776],[4800,0.848],[5800,0.943],[6900,0.934],[8000,0.904],[8800,0.789]]
  })
}

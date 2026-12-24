export const regions={
  '歐系':['BMW','Porsche','Ferrari','Lamborghini','Mercedes-Benz'],
  '美系':['Cadillac','Ford','Chevrolet','Dodge','Pontiac'],
  '日系':['Honda','Toyota','Nissan','Mazda','Subaru','Mitsubishi'],
  '方程式':['Formula'],
  '自製':['自製車']
}
export type Region=keyof typeof regions
export function regionFor(make:string){
  return (Object.keys(regions) as Region[]).find(k=>regions[k].includes(make))
}

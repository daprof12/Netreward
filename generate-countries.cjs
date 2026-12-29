const fs = require('fs');
const path = require('path');
const wcPath = path.join(__dirname, 'node_modules', 'world-countries', 'countries.json');
const wc = JSON.parse(fs.readFileSync(wcPath, 'utf8'));

const countries = wc.map(c => {
  return {
    name: c.name.common,
    code: c.cca2,
    flag: c.flag,
    dial_code: (c.idd && c.idd.root) ? c.idd.root + (c.idd.suffixes && c.idd.suffixes.length === 1 ? c.idd.suffixes[0] : '') : ''
  };
}).sort((a, b) => a.name.localeCompare(b.name));

const tsContent = `export interface CountryData {
  name: string;
  code: string;
  flag: string;
  dial_code: string;
}

export const COUNTRIES: CountryData[] = ${JSON.stringify(countries, null, 2)};
`;

fs.writeFileSync(path.join(__dirname, 'src/lib/countries.ts'), tsContent);
console.log('src/lib/countries.ts generated successfully with ' + countries.length + ' countries.');

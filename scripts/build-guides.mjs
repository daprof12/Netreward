// Writes docs/guides/*.md from src/lib/guides.ts. Node 24 or newer: node scripts/build-guides.mjs
import { writeFileSync } from 'node:fs';
import { guides } from '../src/lib/guides.ts';

const page = (g) => [`# NetReward for ${g.name.toLowerCase()}`, g.intro, ...g.sections.flatMap((s) => [
  `## ${s.title}`, s.text, s.steps?.map((step, i) => `${i + 1}. ${step}`).join('\n'), s.to && `In the app: **${s.button}** (\`${s.to}\`)`,
])].filter(Boolean).join('\n\n') + '\n';

for (const g of guides) writeFileSync(new URL(`../docs/guides/${g.id}.md`, import.meta.url), page(g));
writeFileSync(new URL('../docs/guides/README.md', import.meta.url), `# Guides\n\nMade from \`src/lib/guides.ts\`. Change that file, then run \`node scripts/build-guides.mjs\`.\n\n${guides.map((g) => `- [${g.name}](${g.id}.md): ${g.intro}`).join('\n')}\n\nFor developers: [API reference](../api-reference.md)\n`);

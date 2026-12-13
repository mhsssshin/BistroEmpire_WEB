// Placeholder for scripts whose task card has not been implemented yet; fails loudly instead of pretending to pass.
const [name, card] = process.argv.slice(2);
console.error(`npm run ${name}: not implemented yet — owned by task card ${card} (docs/MILESTONES.md).`);
process.exit(2);

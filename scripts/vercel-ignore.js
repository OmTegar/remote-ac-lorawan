const branch = process.env.VERCEL_GIT_COMMIT_REF;

if (branch === 'main') {
  console.log('Production branch main: continue deployment.');
  process.exit(1);
}

if (branch === 'development' && process.env.DATABASE_URL) {
  console.log('Development Preview has its own DATABASE_URL: continue deployment.');
  process.exit(1);
}

console.log(`Skip Vercel deployment for ref: ${branch || 'unknown'}. Development requires a Preview DATABASE_URL; only main and configured development are allowed.`);
process.exit(0);

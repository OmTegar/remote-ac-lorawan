const branch = process.env.VERCEL_GIT_COMMIT_REF;

if (branch === 'main' || branch === 'development') {
  console.log(`Allowed branch ${branch}: continue Vercel deployment.`);
  process.exit(1);
}

console.log(`Skip Vercel deployment for ref: ${branch || 'unknown'}. Only main and development are allowed.`);
process.exit(0);

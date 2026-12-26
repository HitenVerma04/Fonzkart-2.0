// Unit tests of the website's pure logic (see e2e/README.md → Unit tests). next/jest compiles TypeScript with SWC and
// maps the `@/` imports from tsconfig.json. Only __tests__/ is searched, so the e2e specs, mobile/ (its own node:test
// suites) and backend/ are left alone.
const nextJest = require('next/jest');

const createJestConfig = nextJest({ dir: './' });

module.exports = createJestConfig({
    roots: ['<rootDir>/__tests__'],
    testEnvironment: 'node',
    moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
});

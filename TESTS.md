# TESTS.md

## Testing Framework

Meterline uses Vitest for automated unit testing.

## 1. Cost Calculator Tests

File: `src/utils/costCalculator.test.ts`

| Test | Purpose |
|---|---|
| Normal monthly cost | Verifies input and output token cost calculation. |
| Zero requests | Checks that zero requests produce zero cost. |
| Input tokens only | Verifies input token cost independently. |
| Output tokens only | Verifies output token cost independently. |
| Large requests | Checks calculations with high request volumes. |

## 2. Optimization Engine Tests

File: `src/utils/optimizationEngine.test.ts`

| Test | Purpose |
|---|---|
| Caching savings | Checks estimated caching savings. |
| Batching savings | Checks estimated batch processing savings. |
| Commitment discount | Checks the assumed commitment discount. |
| No double-counting | Verifies that total savings equal the sum of sequential savings. |
| Zero optimization inputs | Checks the result when caching and batching are disabled. |

## 3. Latest Test Results

Command:

`npm test -- --run`

Results:
- Test files passed: 2
- Total tests passed: 10
- Failed tests: 0

## 4. Limitations

These are unit tests using controlled sample inputs. They do not prove actual provider discounts, model quality, production performance, or real-world savings.

Additional integration, API validation, and security tests are still required.

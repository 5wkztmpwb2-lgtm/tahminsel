# Engine validation

Run from this directory with Node.js 20 or newer:

```sh
npm test
```

The suite covers canonical provider identity, market catalogue uniqueness, player-market exclusion and representative combined-market interpretation. Passing this suite is necessary but not sufficient for production readiness; provider data contract and settlement integration tests remain outstanding.

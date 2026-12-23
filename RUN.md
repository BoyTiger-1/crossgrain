# Run Crossgrain

You need Node 20 or newer.

```
cd app
npm install
npm run build
npm run preview
```

Open http://localhost:5112/

Everything after `npm install` works offline. The build in `app/dist` uses relative paths, so it can go on any static host, GitHub Pages included. Opening `index.html` straight from disk will not work, because browsers block module scripts on `file://`.

## Tests

```
cd app
npm test
npm run validate
```

`npm test` takes a few seconds. `npm run validate` breaks all the reference parts again and rewrites `src/data/proof.json`; it takes two to three minutes.

The browser tests need the preview server running and a Chromium binary:

```
CHROME=/path/to/chrome-headless-shell npm run e2e
```

`npm run precompute` rebuilds the seven saved solutions in `public/solved`.

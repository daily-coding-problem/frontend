# Banner source

`brand/banner.png` and `brand/banner.gif` are photographs of this website, built and run again
each time, with its sign-up form used once.

`build.js` starts a throwaway PostgreSQL loaded with the database's `init.sql` and the one problem
in `sample-problem.sql`, the api-service, the mail-service, the email-service and a production
build of this website, all on 127.0.0.1. It stops them and deletes the database afterwards, also
when you interrupt it. Every setting is a made-up value, no mail is sent, and
`zerobounce-stand-in.js` answers the email check in place of the paid ZeroBounce service.

It needs [Flox](https://flox.dev) (the website's own Node.js and pnpm), Java 22, Maven, PostgreSQL
(`initdb`, `postgres`, `pg_isready`, `createdb`, `psql`), Node.js 22.12 or newer to run the script
itself, ffmpeg, `lsof` and a headless Chrome. It finds the one
`npx playwright install chromium-headless-shell` installs; set `CHROME` to use another.

Check out `database`, `api-service`, `mail-service` and `email-service` beside this repository,
or name their folders in `DATABASE_DIR`, `API_SERVICE_DIR`, `MAIL_SERVICE_DIR` and
`EMAIL_SERVICE_DIR`. Install the email-service's packages first, with `pnpm install --frozen-lockfile`
in its folder. Then, from this folder:

```bash
npm ci
npm run build
```

The company logos are kept out of the pictures. The build stops if one, a price or an email address
written on the page would be photographed, or if the home page's sample frame does not show the
problem in `sample-problem.sql`.

Banner: 1600 x 800, shown 800 wide. Colors: paper F7F5FF, ink 211B42, muted 615A7E, rule DDD7F4,
violet 5145DD. Badges in the README: flat-square, label 211B42, value and logo DDD7F4.

`assets/avatar.png` is the Daily Coding Problem organisation's unchanged avatar. The Geist and
Geist Mono fonts are under the SIL Open Font License, in `assets/OFL.txt`.

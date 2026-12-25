# Daily Coding Problem (DCP)

[![License: PolyForm Shield 1.0.0](https://img.shields.io/badge/License-PolyForm%20Shield%201.0.0-blue.svg)](https://polyformproject.org/licenses/shield/1.0.0/)

![Docker](https://img.shields.io/badge/-Docker-2496ED?style=flat-square&logo=Docker&logoColor=white)
![React](https://img.shields.io/badge/-React-61DAFB?style=flat-square&logo=react&logoColor=black)
![Tailwind-CSS](https://img.shields.io/badge/-Tailwind_CSS-white?style=flat-square&logo=tailwind-css&logoColor=38bdf9)
![PostgreSQL](https://img.shields.io/badge/-PostgreSQL-336791?style=flat-square&logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)

![preview](assets/preview.png)

An application whose goal is to provide a platform for users to solve daily coding problems and improve their problem-solving skills. Users sign up by providing their email address and DCP will send them a daily coding problem to solve. If the user would like solutions to their past problems, they can upgrade to a _premium_ account.

## Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Test](#test)
- [License](#license)

## Project Overview

This project is a full-stack application built with Next.js and Tailwind CSS.

## Features

- User authentication
  - Premium account upgrade-flow
  - User profile
- Daily coding problems
  - Problem Solutions (premium feature)

## Installation

Clone the repository.

```bash
git clone https://github.com/daily-coding-problem/frontend.git
cd frontend
```

Install the dependencies.

```bash
pnpm install
```

Create a `.env` file in the root directory and add the environment variables found in [`.env.example`](/.env.example).

## Usage

Start the development server.

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the application.

### Docker

Build the Docker image.

```bash
docker compose build
```

Run the Docker container.

```bash
docker compose up
```

### Sample problem

The home page shows a random problem from the [mail service](https://github.com/daily-coding-problem/mail-service). The site's server asks for it at `MAIL_SERVICE`, so that address must be reachable from the server, not from visitors' browsers. Visitors share one sample for five minutes, because the mail service renders samples and the daily emails under one shared limit.

### Sign-up limit

One visitor can check 10 email addresses and sign up 10 addresses a day. After that the form asks them to try again tomorrow. A visitor is a network address, so people who share one connection share its limit.

Set `TRUSTED_PROXIES` to match how visitors reach the site:

- `0`, the default, when they connect to it directly. Behind a proxy this would count all visitors as one.
- The number of proxies, when every request passes through proxies you run and each adds the caller to `X-Forwarded-For`. A number that is too high lets visitors make up an address and avoid the limit.

The counts are kept in the memory of the running site. A restart clears them, and each copy of the site counts on its own.

## Test

The tests in `test/` cover the sign-up routes and the home page's sample problem, and call nothing outside your computer. Checks do not run on a hosted service. The maintainers run them locally with Bellows, a local check runner. Run this from a committed change. It needs Bellows and [Flox](https://flox.dev) installed:

```bash
bellows verify --repository daily-coding-problem/frontend --base origin/main --profile local
```

It installs with the frozen lockfile, type checks, runs the tests, and builds the production site on Node 18 inside the Flox environment in `.flox/`, using placeholder Supabase settings.

Anyone can also run the type check, tests and build on Node 18 after the Installation steps:

```bash
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

## License

This project is licensed under the [PolyForm Shield License 1.0.0](https://polyformproject.org/licenses/shield/1.0.0/) -- see [LICENSE](LICENSE) for details.

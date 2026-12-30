# Security policy

## Report a problem

Please don't open a public issue. Use [Report a vulnerability](https://github.com/abhinav-tarkar/expert-copilot-app/security/advisories/new) instead.
Include the steps to repeat it and what an attacker could do. This is a one-person project, so expect a first reply
within about a week.

Test only on your own copy, and don't access other people's data.

## Supported version

Only the latest code on `main` gets fixes.

## What to know

- API keys you enter stay in your browser and go only to the AI provider you choose.
- Personal identifiers are masked before text goes to an AI provider, unless you turn that off.
- If you host the optional functions with your own keys, set `ALLOW_SERVER_KEYS=false` unless you want visitors to
  use your free quota.

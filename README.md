# 747 Casino Integration Skill for Claude Code

A Claude Code skill for integrating with the 747 Live Casino API (bridge.747lc.com).

## Features

- User verification across multiple agents
- Hierarchy lookup to find user's parent agent
- Chip transfer/crediting to player and agent accounts
- Token caching and management
- Nonce-based duplicate prevention

## Installation

### Option 1: Clone to plugins directory

```bash
cd ~/.claude/plugins/installed
git clone https://github.com/bossmarc747/claude-skill-747-casino.git
```

### Option 2: Manual installation

1. Download or clone this repository
2. Copy to `~/.claude/plugins/installed/claude-skill-747-casino/`

## Usage

Once installed, Claude Code will have access to the 747 Casino integration knowledge when you:

- Ask about integrating with 747 Casino API
- Need to verify casino users
- Want to implement chip loading/crediting
- Work with the bridge.747lc.com API

## Configuration Required

Set these in your application's database/settings:

```
CASINO_747_TOKEN_MARCTHEPOGI=<token>
CASINO_747_TOKEN_TEAMMARC=<token>
CASINO_747_TOKEN_BOSSMARC747=<token>
```

## API Endpoints Covered

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/Default/GetHierarchy` | GET | Find user's agent and account type |
| `/Default/Transfer` | POST | Credit/debit chips |

## Reference Implementation

See `skills/747-casino/references/` for working TypeScript code:

- `casino.ts` - Main casino service
- `types.ts` - Type definitions
- `constants.ts` - API constants

## License

MIT

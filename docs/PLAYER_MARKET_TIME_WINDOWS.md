# Player-market time-window evidence

## Decision contract
- The time window is selected by exact operator + pre-match/live phase + normalized market key.
- `regulation_90` means 90 minutes plus referee-added stoppage time; extra-time periods and penalty shootouts are excluded.
- `regulation_plus_extra_time_120` means regulation, stoppage time and extra-time periods; penalty shootouts are excluded.
- An undocumented operator/market/phase combination returns `unknown`. It must not be assigned a generic 90- or 120-minute default.
- This is a period-scope profile only. It does not settle statistical outcomes or replace the operator's official settlement feed.

## Verified iddaa profile
Official source: https://www.iddaa.com/yardim/futbol/detay/oyuncu-bahisleri-17034

### Pre-match
- 90 minutes: player goal, first goal scorer, last goal scorer.
- 90 minutes + extra time: both-halves scorer, hat-trick, player goal and team win, header goal, outside-box goal, direct-free-kick goal, player card, red card, goal and card, assist, goal or assist, shots, shots on target, fouls committed/received, offsides, passes, accurate passes, tackles and player specials.

### Live
- 90 minutes: player card, assist, goal or assist, shots, shots on target, fouls committed/received and goalkeeper saves.
- Other live combinations remain unknown until an explicit current rule is verified.

## Verified Bilyoner profile
Official source: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir

### Pre-match
- 90 minutes: player goal, first goal scorer, last goal scorer.
- 90 minutes + extra time: both-halves scorer, hat-trick, player goal and team win, header goal, outside-box goal, direct-free-kick goal, player goal double chance, cards, red cards, goal and card, assists, goal and assist, goal or assist, passes, tackles, fouls committed/received, shots, shots on target, offsides, goalkeeper saves and player specials.

### Live
- 90 minutes: player specials, cards, red cards, goal and card, assists, passes, tackles, fouls committed/received, shots, shots on target, offsides and goalkeeper saves.
- Player goal/first-goal/last-goal markets are 90-minute markets in the published terms.
- Other undocumented live combinations remain unknown.

## Important safeguards
- The phrase "player special" is not a universal catch-all for every provider's player markets. Use only when the source explicitly places the named market under that rule.
- A combined market may have its own period clause; do not inherit the period from one component.
- A live version may use a different period from its pre-match counterpart.
- Nesine, Oley and Misli remain blocked pending operator-specific current player-market evidence.

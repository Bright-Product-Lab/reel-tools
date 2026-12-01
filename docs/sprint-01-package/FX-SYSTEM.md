# Tape Man FX System

## Design principle
The user chooses an outcome. Tape Man chooses the technical implementation.

Do not expose Resolve/Fusion vocabulary in the primary UI.

## Presets

| Preset | User intent | Default behavior |
|---|---|---|
| Impact Zoom | Make the play hit harder | brief punch-in + easing |
| Player Lock | Keep attention on athlete | tracking/framing |
| Speed Ramp | Increase energy | speed up into/out of action |
| Freeze Frame | Emphasize moment | freeze + optional label |
| Spotlight | Identify player | subtle focus/contrast treatment |
| Beat Flash | Sync impact | brief flash |
| Camera Shake | Add energy | restrained shake |
| Slow-Mo Impact | Emphasize skill | slow key moment |
| Player Intro | Identify athlete | name/number/title |
| Clutch Finish | Strong ending | combined controlled impact |

## Beginner controls

### Intensity
0–100

### Duration
short / medium / long

### Timing
before / during / after / centered

### Motion
none / smooth / aggressive

### Focus
player / ball / play

## Interaction contract
Every preset has:
- Preview
- Apply
- Reset

Preview must not spend tokens.

Apply may spend tokens according to the fixed pricing config.

## FX ranking
The product should eventually let the user rank desired FX interactively. Start with a simple ranked list:
1. choose effect
2. drag to priority
3. preview
4. apply

This satisfies the requirement that the user can decide rank without requiring technical parameters.

## Quality rule
If an effect makes the play harder to understand, reduce it or reject it.

Sports evidence beats spectacle.

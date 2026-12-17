# Data Model

## Phase 1 entities

### Project
```text
id
name
sport
date
opponent
teamId
selectedPlayerId
sourceMode: local | catalog
createdAt
updatedAt
```

### Team
```text
id
name
school
homeJersey
awayJersey
```

### Player
```text
id
teamId
name
jerseyNumber
position
```

### Clip
```text
id
projectId
sourceRef
fileName
duration
metadata
```

### Mark
```text
id
clipId
playerIds[]
category
playType
direction
start
end
note
zoomIntent
fxPresetId?
fxParams?
fxTiming?
rank?
```

### Edit
```text
id
projectId
style
markIds[]
orderedMarkIds[]
outputFormat
status
```

### FXPreset
```text
id
name
category
defaultParams
tokenCost
supportedSports[]
```

### TokenLedgerEntry
```text
id
userId
type: grant | spend | refund | bonus | purchase
amount
reason
referenceType?
referenceId?
createdAt
```

Never rely on a mutable balance alone.

## Phase 2 content model

### Event
```text
id
name
sport
dateStart
dateEnd
venue
location
```

### Game
```text
id
eventId
teamA
teamB
dateTime
court
```

### ContentAsset
```text
id
eventId
gameId?
ownerType: tapeman | vendor
ownerId
type: clip | sequence | game | event_pass | photo_pack
title
description
previewRef
sourceRef
tokenPrice
rightsStatus
availability
```

### Entitlement
```text
id
userId
contentAssetId
grantedAt
expiresAt?
```

## Marketplace future
Add Vendor, VendorPayout, RightsDeclaration, Order and RevenueShare only when marketplace validation begins.

# Additions to the official datasets

The files one level up are exact copies of the official `Mock Data.xlsx` and stay that way.

These files add destinations that the official datasets do not contain:

| Record | What |
|---|---|
| City `luxor` (Luxor, EG) | A second Egyptian destination, for domestic flights from Cairo and Nile trips |
| Airport `LXR` (Luxor International Airport, `Africa/Cairo`) | The airport serving Luxor |

Same columns as the official files. `loadReferenceData()` merges them after the official rows, and the same validation runs on the result, so an addition can never point at an unknown country or city.

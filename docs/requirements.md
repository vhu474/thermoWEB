# Device Monitoring Platform: Requirements

## 1. Purpose

Customers sign in, choose one of their devices, choose a field (e.g. temperature), and
see a live chart of that field's measurements.

## 2. Data model

A **user** has a collection of **devices**. A device has a name and a collection of
**fields**. A field has a name, a unit and a collection of **measurements**.

```
User                    identified by email; no record of its own
└── Device[]            one JSON file each: /users/{email}/{id}.json
    ├── id              the file name, e.g. device-1.json
    ├── name
    └── Field[]
        ├── name        stored as "label"
        ├── unit        optional
        ├── url         the field's IoT GURU URL
        └── Measurement[]   not stored: fetched from IoT GURU through url
            ├── time    ms since 1970 (UTC)
            └── value   number
```

| Entity          | Stored in                        | Rules                                                                                                                                                          |
| --------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User**        | Firebase Auth (sign-in only)     | Its devices are the files in `/users/{email}/` (email in lowercase).                                                                                           |
| **Device**      | One device file                  | `name` required. Zero or more fields. A device shared by several users is copied into each user's folder.                                                      |
| **Field**       | The device file's `fields` array | Name (`label`) and `url` required; `unit` optional (`C`/`F` are saved as `°C`/`°F`). Names must differ within a device, ignoring case, spaces and punctuation. |
| **Measurement** | IoT GURU                         | Raw (not averaged), read through the field's `url`. The IoT GURU field must be public.                                                                         |

The client page finds a field, and its chart settings in the page URL, by the field's name;
hence names must differ. Chart settings (Y scale, grid lines, line width and colour, plot
date) are not stored; they live in the page URL, so a bookmark reopens the same chart.

Example device file:

```json
{
  "name": "Device 1",
  "fields": [
    {
      "label": "Temperature",
      "unit": "°C",
      "url": "https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature"
    }
  ]
}
```

## 3. Storage layout (Firebase Storage)

- Path: `/users/{email}/{device}.json` (email in lowercase).
- A user may have several device files in their folder.
- A device shared by several users is copied into each user's folder.
- Folders are not created at sign-up or sign-in. A customer's folder only comes into
  existence when staff add that customer's first device file (Storage has no empty folders; a
  folder is just the files under it).
- A signed-in user with no folder simply has no devices; the app shows "No devices
  assigned yet".

## 4. Access rules

Enforced by `storage.rules`, on Google's servers:

- **Signed-in customer:** may read (and list) only `/users/{their own email}/`. Customers
  can't write anything, anywhere.
- **`@thermoflo.co.nz` staff:** may read and write everything, including adding and editing
  device files for any user.
- **Everyone:** verified email required.

## 5. Data fetching

- After sign-in, the browser lists and downloads the user's device files.
- The browser fetches measurements directly from IoT GURU
  ([API docs](https://iotguru.cloud/apidocs/measurement)):
  `GET https://api.iotguru.cloud/measurement/loadByEpoch/{epoch}/{node}/{field}` returns
  one UTC day's `[timestamp ms, value]` pairs (`{epoch}` = days since 1 Jan 1970 UTC;
  `{node}` and `{field}` come from the field URL). A local day spans up to two UTC days, so
  both are fetched and trimmed to the day.
- Raw measurements only (not IoT GURU's averaged chart data).
- "Live" = today's measurements are refreshed every 60 s. Past days aren't refreshed.

## 6. User interface

All signed-in pages are a 1000 × 1000 tile (the standard page width) with a header showing
the user's photo, role and name, and SIGN OUT. On phones and small or zoomed windows (below
857 × 652, where the tile's text would fall under about 11 px) the pages become one
scrolling column instead, with text that follows browser zoom; the login page stacks the
same way, and on any portrait screen. After sign-in, staff go to the admin page and
customers to the client page.

### Client page (`/devices`)

- **Device selector:** lists the user's allocated devices.
- **Field tabs:** one tab per field of the selected device.
- **Chart:** one live graph per field tab, for one day (the plot date, today by default) in
  the browser's time zone; measurements from other days are dropped. 200 px per hour, so the
  600 px chart shows 3 hours, with a line every half hour. Drag (mouse or touch), scroll
  sideways or use the arrow keys to move along the day. Horizontal lines are evenly spaced
  from Y min to Y max (default 5 lines from 0 to 100: 0, 25, 50, 75, 100). The line breaks
  where measurements are missing, rather than bridging the gap.
- **Day buttons:** the day before and after (not past today), with "Today", "1 Day Ago", …
- **Plot Settings:** plot date, line width, line colour, Y scale min/max, Y grid lines, all
  saved in the URL:
  `?device=&field=&date=&{field}.ymin=&{field}.ymax=&{field}.grid=&{field}.width=&{field}.color=`
- **Plot Chart:** the plot date's measurements, newest first.

### Admin page (`/admin`, staff only)

- **Users column:** every `/users/{email}/` folder, plus ADD USER (asks for an email; the
  folder is created when their first device is added).
- **Devices column:** the user's devices, plus ADD DEVICE (a pop-up asks for a name, then
  creates the device file).
- The device's name (editable) and Delete Device (asks to confirm).
- Field tabs, plus ADD FIELD (a pop-up asks for the field's URI, name and units, then adds
  it and opens its tab), and an editor for the selected field's URI, name and units, plus
  Delete Field (asks to confirm).
- Every edit saves when you leave the box or press Enter; Escape undoes it. Invalid values
  are explained, not saved.

## 7. Open items and constraints

- The measurements endpoint was checked against the test node (`pChrcEl7tBGUUJ2w6joR8Q`) on
  30 Nov 2026.
- The IoT GURU Free plan keeps only 30 days of data.
- Shared devices: the admin page edits one user's copy at a time, so a change must be
  repeated for each user who has that device.

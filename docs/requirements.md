# Spray Booth Monitoring Platform: Requirements

## 1. Purpose

Customers sign in, choose one of their spray booths, choose a field (e.g. temperature), and
see a live chart of that field's readings.

## 2. Data model

- A user can have many spray booths; a spray booth can belong to many users.
- Each spray booth has a name and one or more fields.
- Each field has its IoT GURU URL, e.g.
  `https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature`, plus a name and units.
- A booth's field names must differ, ignoring case, spaces and punctuation, because the
  client page finds a field (and its chart settings in the URL) by its name.
- Chart settings (Y scale min/max, Y grid lines, line width, line colour, plot date) are
  **not** stored. Customers set them on the client page and they are kept in the page's URL,
  so a bookmarked link opens the same chart.
- Reading values needs only the field URL, and the field must be public (not private) in
  IoT GURU.
- One booth = one JSON file ("SBI" = Spray Booth Information).
- The admin page calls a booth a "device".

Example SBI file:

```json
{
  "name": "Spray Booth 1",
  "fields": [
    {
      "label": "Temperature",
      "unit": "°C",
      "url": "https://iotguru.cloud/field/pChrcEl7tBGUUJ2w6joR8Q/temperature"
    }
  ]
}
```

Required: `name`, `fields`, and each field's `label` and `url`. Optional: `unit`.

## 3. Storage layout (Firebase Storage)

- Path: `/users/{email}/{booth}.json` (email in lowercase).
- A user may have several SBI files in their folder.
- A booth shared by several users is copied into each user's folder.
- Folders are not created at sign-up or sign-in. A customer's folder only comes into
  existence when staff add that customer's first SBI file (Storage has no empty folders; a
  folder is just the files under it).
- A signed-in user with no folder simply has no booths; the app shows "No spray booths
  assigned yet".

## 4. Access rules

Enforced by `storage.rules`, on Google's servers:

- **Signed-in customer:** may read (and list) only `/users/{their own email}/`. Customers
  can't write anything, anywhere.
- **`@thermoflo.co.nz` staff:** may read and write everything, including adding and editing
  SBI files for any user.
- **Everyone:** verified email required.

## 5. Data fetching

- After sign-in, the browser lists and downloads the user's SBI files.
- The browser fetches raw values directly from IoT GURU
  ([API docs](https://iotguru.cloud/apidocs/measurement)):
  `GET https://api.iotguru.cloud/measurement/loadByEpoch/{epoch}/{node}/{field}` returns
  one UTC day's `[timestamp ms, value]` pairs (`{epoch}` = days since 1 Jan 1970 UTC;
  `{node}` and `{field}` come from the field URL). A local day spans up to two UTC days, so
  both are fetched and trimmed to the day.
- Raw values only (not IoT GURU's averaged chart data).
- "Live" = today's readings are refreshed every 60 s. Past days aren't refreshed.

## 6. User interface

All signed-in pages are a 1000 × 1000 tile (the standard page width) with a header showing
the user's photo, role and name, and SIGN OUT. On phones and small or zoomed windows (below
857 × 652, where the tile's text would fall under about 11 px) the pages become one
scrolling column instead, with text that follows browser zoom; the login page stacks the
same way, and on any portrait screen. After sign-in, staff go to the admin page and
customers to the client page.

### Client page (`/booths`)

- **Booth selector:** lists the user's allocated booths.
- **Field tabs:** one tab per field of the selected booth.
- **Chart:** one live graph per field tab, for one day (the plot date, today by default) in
  the browser's time zone; readings from other days are dropped. 200 px per hour, so the
  600 px chart shows 3 hours, with a line every half hour. Drag (mouse or touch), scroll
  sideways or use the arrow keys to move along the day. Horizontal lines are evenly spaced
  from Y min to Y max (default 5 lines from 0 to 100: 0, 25, 50, 75, 100). The line breaks
  where readings are missing, rather than bridging the gap.
- **Day buttons:** the day before and after (not past today), with "Today", "1 Day Ago", …
- **Plot Settings:** plot date, line width, line colour, Y scale min/max, Y grid lines, all
  saved in the URL:
  `?booth=&field=&date=&{field}.ymin=&{field}.ymax=&{field}.grid=&{field}.width=&{field}.color=`
- **Plot Chart:** the plot date's readings, newest first.

### Admin page (`/admin`, staff only)

- **Users column:** every `/users/{email}/` folder, plus ADD USER (asks for an email; the
  folder is created when their first device is added).
- **Devices column:** the user's booths, plus ADD DEVICE (a pop-up asks for a name, then
  creates the SBI file).
- The device's name (editable) and Delete Device (asks to confirm).
- Field tabs, plus ADD FIELD (a pop-up asks for the field's URI, name and units, then adds
  it and opens its tab), and an editor for the selected field's URI, name and units, plus
  Delete Field (asks to confirm).
- Every edit saves when you leave the box or press Enter; Escape undoes it. Invalid values
  are explained, not saved.

## 7. Open items and constraints

- The raw-values endpoint was checked against the test node (`pChrcEl7tBGUUJ2w6joR8Q`) on
  30 Nov 2026.
- The IoT GURU Free plan keeps only 30 days of data.
- Shared booths: the admin page edits one user's copy at a time, so a change must be
  repeated for each user who has that booth.

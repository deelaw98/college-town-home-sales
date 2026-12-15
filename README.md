# Which college town is the best deal?

## What this site is for

The dashboard answers one question: **around which university campus do homes cost the least, sell the fastest and sit closest to campus?** It is for anyone comparing college towns as a place to buy, such as a student, a family with a student, or a faculty or staff member about to move. It covers 35,442 completed home sales around 11 university campuses in 18 cities, which closed between March 2023 and March 2026.

The page has three parts, plus a **light and dark mode button** in the header. The page starts in the visitor's system setting, and the button's choice is remembered in that browser.

**Q1 to Q10** answer ten fixed questions about price, speed of sale, taxes and distance. Q1 to Q6 never change. Q7 to Q10 each have their own settings.

**Insights** explains how the price scope changes the results, with before-and-after numbers, a table and a chart, and describes what it was like to build the site with a coding agent.

**Explore the sales** lets you filter the sales yourself. It never changes Q1 to Q10.

- **Filters:**
  - campus area or city;
  - year sold;
  - bedrooms (1 to 5, or 6 or more);
  - a minimum and maximum price;
  - miles to campus, with a two-handle slider and two number boxes that stay in sync;
  - garage, basement and fireplace, each Any, Yes, No or Unknown.
  
  For garage, Yes means 1 or more spaces, No means 0 spaces and Unknown means blank. A blank is always Unknown, never No. The price scope always applies, even if a wider price range is typed.
- **Map:** one marker per city, placed at the median latitude and longitude of that city's sales. Clicking a marker filters everything below to that city. "Show all cities" (or clicking the marker again) clears it.
- **Four key numbers:** sales, median sale price, median days on market and median miles to campus. The days-on-market card says how many sales it skipped because a date is blank.
- **Three charts:** median sale price by city, sale price against miles to campus (one dot per sale), and sales per month.
- **Side-by-side comparison:** compares two campus areas or cities with the current filters.
- **Sortable table:** one row per city. Click a column heading to sort by it.
- **Shareable link:** every setting, including the map choice and the Q7 to Q10 settings, is kept in the page address. "Copy link to this view" copies it.

If nothing matches the filters, the page says so instead of showing empty charts. Every count, median and date range on the page is computed in the browser from the data when the page loads.

## Live site

https://deelaw98.github.io/college-town-home-sales/

## Data notes

The site reads `data/dashboard_data.json`. It is made from `data/college_town_home_sales.csv` by `scripts/build_dashboard_data.py`, and it keeps all **35,442** rows, one per `listing_id`. No row is deleted from the file. Instead, each figure on the page leaves out the rows that cannot be used for it, and the page says how many it left out. Every figure is a **median** unless a question asks for the mean (Q2 and Q3). For an even number of sales, the median is the halfway point between the two middle values.

### How each figure is defined

Every figure in "Explore the sales" uses only sales from $10,000 to $5,000,000 (the price scope).

| Figure | Definition | Rows used with no filters |
|---|---|---:|
| Sales | Count of completed sales | 35,371 |
| Median sale price | Median `sale_price` | 35,371 |
| Median days on market | Median of `contract_date` minus `list_date`, in days | 28,028 |
| Median miles to campus | Median `miles_to_campus`, the straight-line distance to the nearest campus's landmark (not driving distance) | 35,371 |
| Bar chart | Median sale price per city | 35,371 |
| Scatter chart | One dot per sale | 35,371 dots |
| Line chart | Count of sales by the month of `sale_date` | 35,365 |

With no filters, the key numbers are 35,371 sales, a median price of $410,000, a median of 11 days on market and a median of 3.4 miles to campus.

### What the site does about the five problems in the data

`docs/data_description_sheet.md` lists five problems with this dataset. This is what the site does about each one.

**1. Days on market and blank dates.**
- **Definition:** Days on market is the contract date minus the list date: the time from listing to an accepted offer. It does not use `sale_date - list_date`, which would add the time it takes to close.
- **Skipped rows:** **7,400** sales are skipped because they are missing a list date, a contract date or both. 6,180 have no list date, 6,528 have no contract date and 5,308 have neither, and 6,180 + 6,528 − 5,308 = 7,400. That leaves **28,042** sales for days on market, or **28,028** inside the price scope (what "Explore the sales" uses with no filters).
- **Blanks are not zero:** A blank date is never counted as 0 days, because that would make thousands of homes look as if they sold instantly.
- **Real zeros are kept:** The 384 sales that went under contract on the day they were listed really are 0 days, so they are kept.
- **Long waits are kept:** 67 sales took more than 365 days to go under contract. They are also kept, and they are one reason the site uses the median.
- **The blanks are not random.** The share of sales with no list date ranges from 38.0% in Pittsboro, NC (35 of 92) to 5.0% in Lafayette, IN (153 of 3,057). According to the description sheet, most sales with no list date had no listing on record, such as off-market sales and new homes sold by the builder. So a campus's days-on-market figure describes the homes that were listed, and the page says how many sales it skipped for each campus.

**2. Duplicate street addresses.**
- **The problem:** 66 rows share a street address with another row, at 16 addresses. For example, there are 10 rows at 456 E Beaver Ave in State College. 60 of those rows are at 13 State College addresses, which the description sheet explains are different condo units in the same buildings. The other 6 rows are three pairs, in Chapel Hill, Charlottesville and Gainesville, each with two sales about a year or more apart. Each row is a separate sale.
- **What the site does:** It never removes rows by address. It uses `listing_id` as the key. `listing_id` is unique: there are 35,442 rows and 35,442 distinct IDs, in both the JSON file and the SQLite file.

**3. Impossible prices.**
- **The problem:** The lowest sale price in the data is $0 and the highest is $81,510,000.
- **The price scope:** Price figures use only sales from **$10,000 to $5,000,000**. That leaves out **71** sales: 40 under $10,000 (4 of them under $1,000, including 1 at $0) and 31 over $5,000,000.
- **Where the rule applies:** Every figure in "Explore the sales" uses it, so with no filters they keep **35,371** sales. A typed price outside the rule is pulled back inside it, and the page says so. Q2, Q3 and Q9 use all rows instead, as the page explains.

**4. The unreliable `home_type` column.**
- **The problem:** 35,263 rows say `SINGLE_FAMILY`, including the State College condo units. 177 say `HOME_TYPE_UNKNOWN` and 2 say `CONDO`.
- **What the site does:** It does not use `home_type` at all. The column is not in `data/dashboard_data.json`, and no figure depends on it.

**5. Impossible square feet and lot sizes.**
- **The problem:** `living_area_sqft` is 0 on 127 rows. 274 lots are over 10 acres and 20 are over 100 acres, against a median lot of 10,018 sq ft. The largest lot is 1,435,737,600 sq ft.
- **What the site does:** No figure on the site uses living area or lot size. Neither column is in `data/dashboard_data.json`, and the page says they are not used. Because they are not used, they need no filter.

### Sales with no sale date, and the line chart

6 sales have no `sale_date`. They are counted in the Sales card, but they cannot be placed in a month, so the line chart leaves them out. All 6 are inside the price scope, so with no filters the line chart counts **35,365** sales (35,371 − 6). Choosing a year also leaves them out, because their year is unknown.

The first sale in the data closed on 27 March 2023 and the last on 25 March 2026. The line chart covers those **37 months**, and labels the first and last as **partial months**, because the data covers only part of each.

**Why the line chart uses the price scope:** Every figure in "Explore the sales" uses the same filtered sales, so the line chart's total matches the Sales card (apart from the 6 sales with no date). Q9, which counts sales per month for one city, uses all rows instead.

### Where the data comes from

The values are as reported by the collection source in March 2026, and they have not been checked against county records.

## Rebuilding the data file and the answer key

The site reads `data/dashboard_data.json`, made from `data/college_town_home_sales.csv` by `scripts/build_dashboard_data.py`. It keeps all 35,442 rows, one per `listing_id`, and no rows are removed. It holds only the fields the site uses: city and state, campus area, sale price, sale date and month, days on market, bedrooms, year built, miles to campus, latitude and longitude, annual tax, and the garage, basement and fireplace columns. Blanks stay blank (`null`), never 0 or "no". The page applies the price scope and the days-on-market rule itself. The five dataset files are never changed.

Run these from the repository root. They need Python 3 and no extra packages:

```bash
python3 scripts/build_dashboard_data.py
```

```bash
python3 scripts/answer_key.py
```

```bash
python3 scripts/check_dashboard.py
```

- `build_dashboard_data.py` rewrites `data/dashboard_data.json` from the CSV.
- `answer_key.py` prints the answers to Q1 to Q6, and to Q7 to Q10 for a few example settings, then the before-and-after numbers in Insights. It computes them from `data/college_town_home_sales.sqlite` with SQL, not from the JSON, and lists its rules at the top.
- `check_dashboard.py` checks that every field in the JSON equals the SQLite value for the same `listing_id`, blanks included. It then recomputes the dashboard figures, the Q1 to Q10 answers, the Explore key numbers for example filters and the map marker positions from the JSON and compares them with the SQLite results. It prints "OK" or lists the differences.

## Page design

- `assets/site.css` starts with the design tokens: a small named color palette with light and dark values, a type scale and a spacing scale. Every other style, chart color and map marker color comes from these tokens, so a color or size is changed in one place.
- `assets/report.css` styles Q1 to Q10, Insights and Data and methods; `assets/explore.css` styles Explore the sales.
- `assets/charts.js` holds what all 14 charts share: value axes that end just past the largest value, value labels on the answer bars, axis titles with units, and tooltips in the site's style.
- `assets/nav.js` runs the sticky section navigation: on a phone the links open from the "Sections" button, and the section being read is marked.
- `assets/theme.js` runs the light and dark mode button.
- `assets/favicon.svg` is the small house icon in the browser tab.
- While the data loads, the page shows a loading message; if it cannot load, it says so and offers a button to reload. Wherever filters or settings match no sales, a short message says so in place of the chart or table.
- The footer gives the data citation and links to this repository.

## Tools we used

- **[Source Sans 3](https://fonts.google.com/specimen/Source+Sans+3)** (SIL Open Font License), loaded from Google Fonts: the font for all text.
- **Claude Code on the web:** the AI coding agent that wrote the code, the scripts and the data file.
- **The Claude chat assistant:** used to plan the work and to check the agent's numbers.
- **[Chart.js](https://www.chartjs.org/) 4.4.1** (MIT License), loaded from cdnjs: draws the charts.
- **[Leaflet](https://leafletjs.com/) 1.9.4** (BSD-2-Clause License), loaded from cdnjs: draws the map.
- **Map tiles:** the standard [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles (© OpenStreetMap contributors). No API key is needed. In dark mode a CSS filter darkens the tiles; the markers are not filtered.
- **Python 3 standard library:** runs `scripts/build_dashboard_data.py` and `scripts/check_dashboard.py`, with no extra packages.
- **SQLite:** `scripts/check_dashboard.py` uses it to recompute every figure from `data/college_town_home_sales.sqlite`, as a second check.
- **GitHub Pages with GitHub Actions:** `.github/workflows/pages.yml` publishes the site each time `main` is pushed.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

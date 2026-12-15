# Which college town is the best deal?

**Live site:** https://deelaw98.github.io/college-town-home-sales/

This site compares home prices, how fast homes sell, property taxes and distance to campus around 11 university campuses. It is for anyone comparing college towns as a place to buy, such as a student, a family with a student, or a faculty or staff member about to move. It uses 35,442 completed home sales in 18 cities, closed between March 2023 and March 2026. Every number on the page is computed in the visitor's browser from the dataset.

## What the site answers

The page is one long report with ten questions. Q1 to Q6 use the whole dataset and never change. Their answers, as shown on the live site:

- **Q1. Which city has the highest median sale price?** Davis, CA: $889,000, from 941 sales. The lowest is Urbana, IL at $229,900.
- **Q2. Using all rows, which city's mean sale price is furthest above its median?** Athens, GA. Its mean, $491,377, is 32.8% above its median, $370,000, across 2,814 sales. The cause is one sale at $81,510,000, the highest in the dataset. On its own it raises the mean by $28,802. Without it the gap would be 25.0%, and Charlottesville, VA (29.3%) would have the largest gap.
- **Q3. Which cities change rank by mean sale price, all rows against $10,000 to $5,000,000 only?** 3 cities. Athens, GA moves down 2 places (9th to 11th). Madison, WI moves up 1 (10th to 9th), and so does State College, PA (11th to 10th). The other 15 cities keep their rank.
- **Q4. Percent change in median sale price, 2024 to 2025, per campus area:** University of Illinois Urbana-Champaign had the largest increase, 7.6% ($245,000 to $263,500). Two areas fell: The University of North Carolina at Chapel Hill (−4.6%) and University of California, Davis (−1.7%).
- **Q5. Median days on market per campus area:** the slowest is University of Georgia, at 27 days (2,278 sales). The fastest is a 4-way tie at 7 days: University of Illinois Urbana-Champaign, University of Michigan, University of Virginia and University of Wisconsin-Madison.
- **Q6. Total property tax as a percent of total sale price per campus area:** the highest is University of Illinois Urbana-Champaign at 1.93%, and the lowest is Purdue University at 0.63%.

Q7 to Q10 have settings. Their answers and charts are computed in the browser from the visitor's settings, so they change as the visitor changes them:

- **Q7.** For a chosen number of bedrooms, which city has the lowest median sale price? The page shows every city's median and number of sales.
- **Q8.** For a chosen price range, which city has the shortest median days on market? The page shows every city's median and the number of sales used.
- **Q9.** For a chosen city and year, how many sales were there in each month, and which month had the most?
- **Q10.** For a chosen campus area, maximum budget and minimum number of bedrooms, how many sales match, and what is their median distance to campus?

Each question has a written answer with exact numbers, a chart with the answer highlighted, and a "Show the numbers as a table" view. Ranges include their end values. If nothing matches, the page says so.

## Insights

- **P1, data quality:** explains why the site limits prices to $10,000 to $5,000,000 and shows how that changes the results, with before-and-after numbers, a table and a chart.
- **P2, working with a coding agent:** compares building this site with a coding agent against doing the analysis by hand in a Jupyter notebook.

## Features

- **Explore the sales:**
  - filters for campus area or city, year sold, bedrooms and price range;
  - four key numbers that update right away: sales, median sale price, median days on market and median miles to campus;
  - three charts.
- **Map:** one marker per city, at the median location of its sales. Clicking a marker filters Explore to that city, and "Show all cities" clears it. It uses OpenStreetMap tiles, with no API key.
- **Miles to campus:** a two-handle slider plus From and To boxes that stay in sync.
- **Garage, basement and fireplace:** each filter can be Any, Yes, No or Unknown. A blank is Unknown, never No.
- **Shareable link:** every setting, including the map choice and the Q7 to Q10 settings, is saved in the page address. "Copy link to this view" copies it.
- **Side-by-side comparison:** two campus areas or cities, with the current filters.
- **Sortable table:** one row per city. Click a column heading to sort.
- **Light and dark mode:** starts from the visitor's system setting and remembers the visitor's choice.
- **Data and methods:** a section at the bottom of the page with every rule and the data citation.

The page works on phones with no sideways scrolling. It shows a loading message while the data loads, and a friendly message if the data cannot load.

## How it was built

The site was built with **Claude Code on the web**, an AI coding agent, using the model **Opus 5.5**. I planned each step, the agent opened **one pull request per step**, and I reviewed each pull request before merging it.

- **Part 1:** PRs #1 to #4 built the first dashboard.
- **Part 2:**
  - PR #5: data file and answer key;
  - PR #6: Q1 to Q10;
  - PR #7: Explore the sales;
  - PR #8: dark mode, map tiles and Insights;
  - three design rounds: **PR #9** (typography, color palette, layout and spacing), **PR #10** (chart finish, tooltips and controls) and **PR #11** (finishing touches and final review).

[AGENT_LOG.md](AGENT_LOG.md) records each prompt, what the agent produced, and what I checked or changed.

**Tools:**
- [Chart.js](https://www.chartjs.org/) 4.4.1 and [Leaflet](https://leafletjs.com/) 1.9.4, both from cdnjs;
- [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles (© OpenStreetMap contributors);
- the [Source Sans 3](https://fonts.google.com/specimen/Source+Sans+3) font from Google Fonts;
- Python 3 and SQLite for the scripts;
- GitHub Pages with GitHub Actions for publishing.

The site is plain HTML, CSS and JavaScript with no build step.

## Data rules

The site reads `data/dashboard_data.json`, which keeps all 35,442 rows of `data/college_town_home_sales.csv`. The five dataset files are never edited. `docs/data_description_sheet.md` describes the data and its problems.

- **Price scope:** price figures use only sales from **$10,000 to $5,000,000**, both ends included. This leaves out **71** sales: 40 under $10,000 (one at $0) and 31 over $5,000,000 (up to $81,510,000). Q2, Q3 and Q9 use all rows, as the questions ask. The price scope always applies in Explore and in Q7, Q8 and Q10, even if a visitor types a wider range.
- **Days on market:** `contract_date` minus `list_date`. **7,400** sales are missing one or both dates, so they are skipped, leaving 28,042. A blank date is never counted as 0 days.
- **Medians:** every figure is a median unless the question asks for a mean.
- **Blanks:**
  - blanks stay blank, never 0 or "no";
  - 6 sales have no sale date, so they can't be placed in a month or year;
  - for the garage filter, Yes means `garage_spaces` of 1 or more, No means 0, and Unknown means blank (12,225 rows);
  - `has_garage` is never blank and often disagrees with `garage_spaces`, so it is not used.
- **Ties:** when cities or areas share the top or bottom value, all of them are named and highlighted.
- **listing_id:** each sale is identified by its `listing_id` (35,442 rows, 35,442 distinct IDs). Rows that share a street address, such as condo units in one building, are separate sales and are never removed.
- **Not used:** `home_type` is unreliable, and living area and lot size are not needed for any figure. None of the three is used.

## Rerunning the scripts and checks

Run these from the repository root. They need only Python 3, with no extra packages.

```bash
python3 scripts/build_dashboard_data.py
```

```bash
python3 scripts/answer_key.py
```

```bash
python3 scripts/check_dashboard.py
```

- **`build_dashboard_data.py`** rebuilds `data/dashboard_data.json` from the CSV.
- **`answer_key.py`** prints the answers to Q1 to Q6, Q7 to Q10 for example settings, and the Insights numbers. It computes them with SQL from `data/college_town_home_sales.sqlite`, not from the JSON.
- **`check_dashboard.py`** does two things, then prints "OK" or lists the differences:
  - checks every field in the JSON against SQLite;
  - recomputes every answer from the JSON and compares it with `answer_key.py`.

For each pull request, the agent also tested the page in a headless browser on a local copy of the site: page answers against `answer_key.py`, Q7 to Q10 at many settings, filters, layout on phones, and both color modes. Those browser tests ran in the agent's own environment and are not stored in this repository. Each pull request lists their results.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

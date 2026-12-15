# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-11-13: Planning and building the dashboard data file

- **Asked (prompt 1):**

```
Read AGENTS.md and docs/data_description_sheet.md first.

I am building a dashboard for the page index.html, called
"Which college town is the best deal?". It should have a campus
dropdown (with an "All" option), number cards (sales count, median price,
median days on market, median miles to campus), a bar chart of median
price by city, a scatter chart of price vs. miles to campus, and a line
chart of sales per month.

Rules:
- Do NOT edit anything in the data/ folder.
- Do not put any passwords or API keys in the repo. It is public.
- Use the median, not the average.
- Exclude sale prices under $10,000 and over $5,000,000 from price charts
  and say this rule on the page.
- Days on market = contract_date minus list_date. Skip rows missing either
  date and show how many rows were skipped.
- Never remove duplicate addresses. Use listing_id as the key.
- Do not use home_type.
- Filter out living_area_sqft = 0 and very large lots before using them.

Do not change any files yet. First write a short plan: what files you
will create, how the page will load the data (the dataset has 35,442 rows,
so suggest a way to keep the page fast), which chart library you will use,
and how you will test it. Then wait for my approval.
```

- **Asked (prompt 2):**

```
I approve the plan with answer (a): leave out living_area_sqft and
lot_size_sqft, and say on the page that they are not used.

Before you start, recheck one number. You said 6,400 rows are skipped
for days on market. The data description sheet says days on market can be
computed on 28,042 rows, so I expect 35,442 - 28,042 = 7,400 skipped.
Count it from the CSV and tell me the real number and why it differs.

Let's work in small steps, one pull request each. Do step 1 only:
- scripts/build_dashboard_data.py
- data/dashboard_data.json
- scripts/check_dashboard.py (checks the numbers from the SQLite file)
- a short section in README.md on how to rerun the script

Do not touch index.html yet. In the pull request, list the counts you
checked: total rows, rows kept for price charts, rows with days on market,
and rows without a sale date. Then stop and wait for me.
```

- **Agent produced:** A plan, then a pull request (#1) with a build script, a smaller data file, a check script, and a README section.
- **Checked or changed:** The agent said 6,400 rows were skipped for days on market. The data description sheet says days on market can be computed on 28,042 rows, and 35,442 minus 28,042 is 7,400, not 6,400. I asked the agent to recount. It confirmed 7,400, said its 6,400 was an arithmetic mistake, and corrected the pull request. I then reviewed the pull request: only four files changed, and `index.html` and the five dataset files were not touched. I merged it, and the Pages publish run passed.

## 2026-11-13: Dashboard page with the campus dropdown and number cards

- **Asked:**

```
Step 1 is merged. Do step 2 only: replace the placeholder index.html with
the dashboard page, but no charts yet.

- Put the code in assets/dashboard.js and assets/dashboard.css.
- Title "Which college town is the best deal?" with a short intro.
- A campus dropdown with an "All" option.
- Four number cards: sales count, median price, median days on market,
  median miles to campus. All values are computed in the browser from
  data/dashboard_data.json for the selected campus.
- State the price rule ($10,000 to $5,000,000) and the number of rows
  it removes, the skipped-days-on-market count, and that square feet
  and lot size are not used.
- Keep the data credit and citation in the footer.
- It must work on a phone and show no console errors.
- Do not edit anything in data/.

Open one pull request. In it, list the card values for All, for
Champaign/Urbana's campus (University of Illinois Urbana-Champaign), and
for Ann Arbor's campus (University of Michigan), and say how you checked
them against scripts/check_dashboard.py. Then stop and wait for me.
```

- **Agent produced:** A pull request (#2) that replaced the placeholder `index.html` with the dashboard page, and added `assets/dashboard.js` and `assets/dashboard.css`. It listed the card values for All campuses, the University of Illinois Urbana-Champaign, and the University of Michigan. Its own browser test matched every card to the SQLite figures from `scripts/check_dashboard.py` for all 12 dropdown options. While testing, the agent noticed that Davis showed "2 mi" while the other campuses showed one decimal (for example "2.1 mi"), and it changed the page to always show one decimal.
- **Checked or changed:** I checked that the pull request changed only three files (`index.html`, `assets/dashboard.css`, `assets/dashboard.js`) and nothing inside `data/`, then merged it. The publish run after the merge failed (run #4). I re-ran it and it passed. I then opened the live site in an incognito window and saw that the "All campuses" cards matched the agent's table: 35,442 sales, $410,000 median price (35,371 sales used, 71 left out), 11 days on market (28,042 sales used, 7,400 skipped), and 3.4 miles to campus.

## 2026-11-13: The three charts

- **Asked:**

```
Step 2 is merged. Do step 3 only: add the three charts, with Chart.js
loaded from cdnjs at a pinned version.

- Bar chart: median sale price by city for the selected campus.
- Scatter chart: sale price vs. miles to campus for the selected campus.
  Draw every point (no sampling). Use small dots and no animation.
- Line chart: number of sales per month for the selected campus. Label
  the first and last months as partial months.
- All three charts update when the campus dropdown changes, and they
  use the same price rule ($10,000 to $5,000,000) as the cards. Say so
  under the charts.
- Give each chart a title that states the finding, axis labels with
  units, and a table view for screen readers.
- Use colors that are readable for colorblind users, and make sure it
  works on a phone with no sideways scrolling and no console errors.
- Do not edit anything in data/.

Open one pull request. In it, list for "All" and for the University of
Michigan: the number of points in the scatter chart, the highest median
price among the cities, and the total number of sales in the line chart.
Say how you checked them against scripts/check_dashboard.py. Then stop and
wait for me.
```

- **Agent produced:** A pull request (#3) that added a bar chart (median price by city), a scatter chart (price against miles to campus, with every point drawn), and a line chart (sales per month, with the first and last months marked as partial). Each chart has a title that states a finding, axis labels, and a "Show the numbers as a table" view. It reported that every chart number matched `scripts/check_dashboard.py` for "All" and all 11 campuses. The line chart counts all sales except the 6 with no sale date and does not use the price rule, because it counts sales, not prices. The agent kept this and said so on the page.
- **Checked or changed:** The agent made two mistakes of its own and fixed them before opening the pull request. Its phone screenshots showed overlapping price labels under the bar chart and a missing "(partial)" label on the last month. The agent also said it could not load Chart.js from cdnjs in its test environment, so it tested with the same version from npm and asked me to confirm the charts on the live site. I checked that the pull request changed only `index.html`, `assets/dashboard.js` and `assets/dashboard.css`, and nothing inside `data/`. I also checked that the numbers made sense: the scatter point count for All (35,371) equals the number of sales kept by the price rule, and for Michigan 3,007 = 3,021 minus 14 sales left out. The line chart total for All (35,436) equals 35,442 minus the 6 sales with no sale date. I confirmed the pinned Chart.js 4.4.1 file exists on cdnjs. I merged the pull request, and on the live site all of the checks passed: the charts appear, and the numbers match the agent's report for All and for the University of Michigan.

## 2026-11-13: README

- **Asked:**

```
Step 3 is merged. Do step 4 only: finish README.md. Change nothing else:
do not edit index.html, assets/, scripts/, data/ or AGENT_LOG.md.

Rewrite README.md for the finished site:

1. Replace the title with "Which college town is the best deal?".
2. Delete the whole "Start here (delete this section before you
   submit)" section, including its file table.
3. "What this site is for": the question the dashboard answers, who it
   is for (for example a student or family comparing college towns),
   and what each part of the page shows (campus dropdown, four number
   cards, bar chart, scatter chart, line chart).
4. "Live site": https://deelaw98.github.io/college-town-home-sales/
5. "Data notes": say which rows are left out or skipped and why, and
   how every figure is defined. Cover each of the five problems from
   docs/data_description_sheet.md: days on market and blank dates,
   duplicate street addresses, impossible prices, the unreliable
   home_type column, and impossible square feet and lot sizes. For each,
   say what this site does about it. Use the real counts from the
   repo (for example 71 sales left out by the price rule, 7,400 skipped
   for days on market, 6 sales with no sale date) and check each number
   against data/dashboard_data.json or scripts/check_dashboard.py before
   you write it. Explain why the line chart does not use the price
   rule.
6. Keep the section on how to rerun the scripts that you wrote in
   step 1.
7. "Tools we used": Claude Code on the web (the coding agent that wrote
   the code), the Claude chat assistant (I used it to plan the work and
   to check the agent's numbers), Chart.js 4.4.1 from cdnjs, Python 3
   standard library for the scripts, SQLite for the check script, and
   GitHub Pages with GitHub Actions for publishing.
8. Keep the "Citation" section as it is.
9. Delete the "Who did what" section. I worked alone.

Do not claim anything you have not checked. Open one pull request and
list in it each number you verified and how. Then stop and wait for me.
```

- **Agent produced:** A pull request (#4) that rewrote `README.md` with the site's purpose, the live link, a table that defines every figure, a section on each of the five data problems, the tools used, and the citation. It removed the "Start here" and "Who did what" sections.
- **Checked or changed:** While writing, the agent reworded a few sentences that claimed more than it had checked, and it added the exact split of the duplicate addresses (60 rows at 13 State College addresses plus 3 pairs). I read the finished README and compared its numbers with the data description sheet, including 71 sales left out by the price rule, 7,400 skipped for days on market, the 66 duplicate-address rows, 127 homes with 0 square feet, and 274 lots over 10 acres. They all matched.

## 2026-12-14: Part 2 step 1, data file and answer key (PR #5)

- **Asked:**

```
First, update your working branch from the latest main on GitHub so
you start from the merged Part 1 work (PRs #1 to #4 and the AGENT_LOG
commit). Then continue with the steps below.

Read AGENTS.md and docs/data_description_sheet.md first.

We are starting Part 2 (the final project). The site must answer ten
questions (Q1 to Q10) with charts, and have filters, a map, a range
slider, a table, and light/dark modes. This first step is data only.
Do not touch index.html or assets/ yet.

Rules for every number:
- Price scope: sale_price from $10,000 to $5,000,000, both ends included.
  Q2, Q3 and Q9 use all rows (Q3 uses both versions).
- City = city and state together (18 values). Campus area = the
  university column (11 values).
- Days on market = contract_date minus list_date. Skip rows missing
  either date. A blank is never zero.
- Year and month come from sale_date.
- Use the median unless a question says mean.
- Never remove rows because of a duplicate address. listing_id is the key.
- Do NOT edit the five dataset files in data/. Do not put secrets in the repo.

Do this, in one pull request:

1. Update scripts/build_dashboard_data.py so data/dashboard_data.json
   keeps all 35,442 rows and has every field the site needs: listing_id,
   city, state, university, sale price, sale date (or year and month),
   list date and contract date (or days on market), bedrooms, year built,
   miles_to_campus, latitude, longitude, tax_annual_amount, and the garage,
   basement and fireplace columns. Use the real column names from the data
   description sheet. Keep blanks as null, never as 0 or "no". Keep the
   file small enough to load fast (under about 5 MB; use short keys or
   arrays if needed) and tell me the size.

2. Write scripts/answer_key.py. It reads the SQLite file (not the JSON)
   and prints the answers to Q1 to Q6 under the rules above:
   Q1 median price per city and the highest. Q2 mean and median per city
   with all rows, the gap as (mean - median) / median, and the largest.
   Q3 rank of cities by mean price with all rows and with the price rule,
   and which cities change rank and by how many places. Q4 percent change
   in median price from 2024 to 2025 per campus area, the largest, and
   every decrease. Q5 median days on market per campus area, slowest and
   fastest. Q6 total tax divided by total price per campus area, using
   rows with a valid price and tax greater than 0 and less than 10% of the
   sale price, highest and lowest. Report ties. It should also have
   functions for Q7 to Q10 that take settings (bedrooms, price range, city
   and year, campus + max budget + min bedrooms) and print the answers,
   with a few example settings.

3. Update scripts/check_dashboard.py so it also recomputes the same
   answers from the JSON file and compares them with answer_key.py.
   It should print OK or list the differences.

4. Add a short README section on how to rerun the scripts. Do not
   rewrite the rest of the README yet.

In the pull request, list: the JSON file size, the row count, how many
rows have each blank field, and the full Q1 to Q6 answers from
answer_key.py. Say anything you were not sure about. Then stop and wait
for me.
```

- **Agent produced:** A pull request (#5) with four changes:
  - `scripts/build_dashboard_data.py` now writes all 35,442 rows with every field the site needs, into a 3.5 MB `data/dashboard_data.json`.
  - `scripts/answer_key.py` is new. It computes Q1 to Q6 from the SQLite file and has functions for Q7 to Q10.
  - `scripts/check_dashboard.py` now recomputes the answers from the JSON and compares them.
  - `README.md` has a section on rerunning the scripts.

  The pull request listed the blank count for every field and the full Q1 to Q6 output.
- **Checked or changed:** The Q7 to Q10 functions were guesses. My prompt listed only the settings for Q7 to Q10 and not the exact question text, so the agent guessed what each question asked. It said so under "Things I was not sure about" and asked me for the exact questions. I sent the exact wording at the start of the next step. I reviewed the pull request's Files changed: only the scripts, `README.md` and `data/dashboard_data.json` changed, and none of the five dataset files. I merged it and checked that the live site still worked.

## 2026-12-14: Part 2 step 2, the Q1 to Q10 report page (PR #6)

- **Asked:**

```
PR #5 is merged. Update your branch from main first, then do step 2
only: build the Q1 to Q10 sections of the site. Read AGENTS.md and
docs/data_description_sheet.md again if you need to.

Fix first: scripts/answer_key.py has guesses for Q7 to Q10. These are
the exact questions. Make the functions match them, and update
check_dashboard.py to compare them too:
Q7. For a selected number of bedrooms (exactly that number), which
    city has the lowest median sale price? Show every city's median
    sale price and number of sales for that bedroom count.
Q8. For a selected price range, which city has the shortest median days
    on market? Show every city's median days on market and the number
    of sales used.
Q9. For a selected city and year, how many sales were recorded in each
    month, January to December? Use all rows with a sale date.
    Identify the month with the most sales.
Q10. For a selected campus area, maximum budget, and minimum number of
    bedrooms, what is the median distance to campus (miles_to_campus),
    and how many sales meet the conditions?
Rules: ranges and limits include their end values (a $400,000 maximum
includes a $400,000 sale). In Q7, Q8 and Q10 the price scope
($10,000 to $5,000,000) still applies even if a visitor types a higher
amount. Q9 uses all rows. Report ties.

Build the page:
- index.html becomes one long page that reads like a report, with a
  short intro and ten sections labeled Q1 to Q10. Each section has the
  question, a written answer with the exact numbers, and a chart.
  Format numbers ($889,000 and 7.6%, never raw decimals). Label the key
  values on the chart or in a tooltip.
- Q1 to Q6 always use the whole dataset and never change with any filter.
- Q7 to Q10 must be computed in the browser from the data, and both the
  chart and the written answer must update when the visitor changes the
  settings: Q7 bedrooms; Q8 a minimum and a maximum price (number
  inputs, any amount); Q9 a city and a year; Q10 a campus area, a
  maximum budget (number input, any amount) and a minimum number of
  bedrooms. Show a friendly message when nothing matches.
- Use at least three different chart types across the ten questions
  (for example bar, line or slope, and histogram or scatter). Choose
  what fits each question, and tell me which chart you used for each.
- Highlight the answer city or cities in one accent color and keep the
  others in a quiet color.
- Put all colors in CSS variables so a dark mode can be added next
  step. Use a free Google Font. Chart.js 4.4.1 from cdnjs is fine.
- Keep the existing campus dropdown, number cards and three charts as
  an "Explore" section below Q10 for now. Do not delete it. Move the
  rules text (price rule, days on market, blanks, and the data
  citation) into a "Data and methods" section at the bottom.
- It must work on a phone with no sideways scrolling and no console
  errors. Do not edit anything in data/.

Test in a headless browser: check that every Q1 to Q6 answer on the
page matches scripts/answer_key.py, and check Q7 to Q10 at several
different settings, including a price range where nothing matches and
a maximum budget above $5,000,000. Open one pull request. List each
check and its result, and say anything you were not sure about. Then
stop and wait for me.
```

- **Agent produced:** A pull request (#6):
  - `answer_key.py` and `check_dashboard.py` now match the exact Q7 to Q10 questions.
  - `index.html` became one long report: Q1 to Q10, each with a written answer, a chart and a table view.
  - Q7 to Q10 are computed in the browser from their settings.
  - The old dashboard moved into an Explore section, and the rules moved into Data and methods.

  Its headless browser test had 38 checks: Q1 to Q6 against `answer_key.py`, and Q7 to Q10 at many settings, including a price range with no sales and a budget above $5,000,000. All 38 passed.
- **Checked or changed:** Step 2 was ready before I had merged PR #5. The agent's branch was still the branch of PR #5, so pushing would have added step 2 to that pull request. The agent stopped and asked me how to continue. I merged #5 first and answered: "A. PR #5 is merged. Rebase step 2 onto the new main and open a separate pull request for it." The agent then rebased and opened #6. I reviewed its Files changed, merged it and checked the live site. In my next prompt I asked for four fixes I had found:
  - the exact Q1 to Q6 question text;
  - a Q2 explanation that names the cause of Athens' gap;
  - "largest increase" instead of "largest change" in Q4;
  - removing leftover broken text under the Explore charts.

## 2026-12-14: Part 2 step 3, Explore the sales (PR #7)

- **Asked:**

```
PR #6 is merged. Update your branch from main, then do step 3 only:
the required interactive features. Do not change how Q1 to Q10 are
computed.

Fixes first:
a) Replace the Q1 to Q6 question text on the page with the exact
   wording:
Q1. Which city has the highest median sale price? Show the median sale
    price of every city.
Q2. Using all rows (no price rule), which city's mean sale price is
    furthest above its median, as a percent of the median? Show the mean
    and median of every city, and explain in one or two sentences what
    causes the largest gap. Compute the gap as (mean minus median)
    divided by the median.
Q3. Rank the cities by mean sale price twice: once using all rows, and
    once using only sales with a sale_price from $10,000 to $5,000,000,
    inclusive. Which cities change rank, and by how many positions?
    Rank 1 is the highest mean.
Q4. For each campus area, what was the percent change in median sale
    price from 2024 to 2025? Which campus area had the largest increase,
    and which campus areas had a decrease?
Q5. For each campus area, what is the median days on market? Which
    campus area is the slowest (highest median), and which is the
    fastest (lowest median)?
Q6. For each campus area, what is the total annual property tax as a
    percent of the total sale price? Add up tax_annual_amount and add up
    sale_price for the campus area, then divide the first sum by the
    second. Use rows with a valid price and a tax_annual_amount greater
    than 0 and less than 10% of the sale price. Which campus area has
    the highest tax burden, and which has the lowest?
b) Q2: the explanation must name what causes Athens' gap, with numbers
   from the data (for example the specific very high sale or sales and
   how much they move the mean). Check it in answer_key.py.
c) Q4: the written answer should say "largest increase", not "largest
   change".
d) Remove the leftover broken text under the Explore charts ("For the
   selected campus. For all campuses, this leaves out...").

Then rebuild the "Explore by campus" section into an "Explore the
sales" section with all of these. Q1 to Q6 must never change with these
filters. Q7 to Q10 keep their own controls.

1. Filters and key numbers: campus area or city, year, number of
   bedrooms, and price range (min and max number inputs). Key numbers
   (number of sales, median sale price, median days on market, median
   miles to campus) update right away when any filter changes. The
   price rule always applies.
2. Map filter: an interactive map (Leaflet from cdnjs, pinned version)
   with one marker per city, placed at the median latitude and
   longitude of its sales. Clicking a marker filters the Explore
   charts, key numbers and table to that city, and there is a clear way
   to reset. Use basemap tiles that are readable in light and dark
   mode, with the required attribution.
3. Range filter for distance from campus (miles_to_campus): a
   two-handle range slider plus min and max number inputs. Dragging
   updates the inputs and typing updates the slider.
4. Home feature filter: garage, basement and fireplace, each with Any,
   Yes, No and Unknown. A blank is Unknown, never No. Garage: Yes means
   1 or more spaces, No means 0, Unknown means blank.
5. Shareable filters: every filter setting (including the map choice
   and the Q7 to Q10 settings) is saved in the page address, so
   opening a copied link shows the same view.
6. Side-by-side comparison: pick two campus areas or two cities and
   show at least median sale price and number of sales side by side
   (also median days on market and median miles), using the current
   filters.
7. Sortable table: one row per city for the current filters (sales,
   median price, median days on market, median miles). Clicking a
   header sorts it. Use proper SVG sort icons that show the sorted
   column and direction (not text arrows), and set aria-sort.
8. A friendly message when the filters match no sales, and a loading
   message while the data loads.

Keep the colors as CSS variables (dark mode comes next step). It must
work on a phone with no sideways scrolling and no console errors. Do
not edit anything in data/.

Test in a headless browser: check the key numbers against SQLite for
at least five filter combinations (including a feature filter set to
Unknown and a map click), check that a copied URL restores the same
view, and check that the slider and inputs stay in sync. Open one pull
request, list each check and its result, and say anything you were not
sure about. Then stop and wait for me.
```

- **Agent produced:** A pull request (#7) with the four fixes and a new "Explore the sales" section:
  - filters and key numbers;
  - a Leaflet map with one marker per city;
  - the miles slider with number boxes;
  - garage, basement and fireplace filters;
  - a shareable link;
  - the side-by-side comparison;
  - the sortable table with SVG sort icons;
  - loading and no-match messages.

  The key numbers were checked against SQLite for several filter combinations, including a map click.
- **Checked or changed:** The agent flagged that the garage columns disagree. `has_garage` is never blank, while `garage_spaces` is blank on 12,225 rows. For example, 9,418 rows say `has_garage = 0` with blank spaces. It offered to use `has_garage` for Yes and No instead. I chose to keep treating a blank `garage_spaces` as Unknown.

  The map used CARTO tiles. The agent's sandbox could not load map tiles, so it could not see them. After merging, I opened the live site and found "API KEY REQUIRED" on every map tile. In step 4 I asked for the standard OpenStreetMap tiles instead. I also found on my phone that the Q2, Q3 and Q4 tables were too wide, and asked for that fix in step 4 too.

## 2026-12-14: Part 2 step 4, dark mode, map tiles, phone tables and Insights (PR #8)

- **Asked:**

```
PR #7 is merged. Update your branch from main, then do step 4 only.
Do not change how Q1 to Q10 or the Explore figures are computed.

1. Light and dark mode toggle: a clearly labeled button in the header
   that switches themes. Start from the visitor's system setting, and
   remember the choice in the browser (wrapped in try/catch). Every
   chart, the map tiles, tooltips, the table, the sort icons and all
   controls must stay readable in both modes, and charts must redraw
   with the theme colors when it changes.

2. Fix the map: the live site shows "API KEY REQUIRED" from CARTO on
   every tile, so the basemap is broken. Do not use any API key (the
   repo is public). Switch to the standard OpenStreetMap tiles
   (https://tile.openstreetmap.org/{z}/{x}/{y}.png) with the required
   "© OpenStreetMap contributors" attribution. For dark mode, darken
   the tile layer with a CSS filter (for example invert and
   hue-rotate on the tile pane only, not the markers), so streets stay
   readable in both modes. Make the markers clearly visible on both
   backgrounds (accent color with a contrasting border, and the
   selected city highlighted). Since your sandbox cannot load tiles,
   tell me exactly what I should see on the live site so I can check.

3. Phone layout: on a phone, the Q2, Q3 and Q4 tables (and any other
   table) must fit the screen with no sideways scrolling, even inside
   their own box. Use the same approach as the Explore table.

4. Replace the Q7 to Q10 headings with the exact question wording,
   like Q1 to Q6:
Q7. For a selected number of bedrooms (exactly that number), which city
    has the lowest median sale price? Show every city's median sale
    price and number of sales for that bedroom count.
Q8. For a selected price range, which city has the shortest median days
    on market? Show every city's median days on market and the number
    of sales used.
Q9. For a selected city and year, how many sales were recorded in each
    month, January to December? Use all rows with a sale date. Identify
    the month with the most sales.
Q10. For a selected campus area, maximum budget, and minimum number of
    bedrooms, what is the median distance to campus (miles_to_campus),
    and how many sales meet the conditions?

5. Insights section (after Q10, before Explore), titled "Insights",
   with two parts of about 150 to 300 words each:

   P1. Data quality: impossible prices. Explain the price scope rule
   ($10,000 to $5,000,000) and how it changed the results, with
   before-and-after numbers computed by answer_key.py: for example the
   mean sale price overall and for Athens, GA with all rows and with
   the rule, the Q3 rank changes, and the effect of the single
   $81,510,000 sale on Q2. Include at least one chart or table.
   Every number must match the rest of the site.

   P2. Working with a coding agent, compared with doing the analysis
   myself in pandas or SQL in a Jupyter notebook. Write it in first
   person, from my point of view. Use these real examples from this
   project:
   - In Part 1 you said 6,400 rows were skipped for days on market. I
     checked the data description sheet (35,442 - 28,042 = 7,400) and
     you confirmed it was an arithmetic slip.
   - You built scripts/answer_key.py from SQLite and a check that
     recomputes everything from the JSON, so I could check every number
     on the page against an independent source. You also planted
     errors to prove the check can fail.
   - You found and fixed phone layout problems from your own
     screenshots (Q3 labels cut off, a Q4 label overlapping, tables
     too wide), which would take me much longer by hand.
   - The garage columns disagree (has_garage is never blank, while
     garage_spaces is blank on 12,225 rows), and you flagged it for me
     to decide instead of guessing.
   - Your sandbox could not load cdnjs, Google Fonts or the map tiles,
     so I had to check the live site myself. That is how I found the
     map showing "API KEY REQUIRED" on every tile after step 3.
   - I merged one pull request per step and checked each one's files.
   My preference: I prefer the coding agent for this kind of project.
   It built a full interactive website much faster than I could, so I
   spent my time analyzing the results and checking its numbers
   instead of doing the slow, repetitive coding work myself.
   Keep it honest: do not add events that did not happen.

6. Data and methods: add one short paragraph on the garage, basement
   and fireplace filters: a blank is Unknown, never No; garage uses
   garage_spaces (Yes = 1 or more, No = 0, Unknown = blank) because
   has_garage is never blank and disagrees with garage_spaces on many
   rows (give the counts). Also state which chart types are used for
   Q1 to Q10.

It must work on a phone with no sideways scrolling and no console
errors, in both modes. Do not edit anything in data/. Test in a
headless browser, take screenshots of light and dark mode on desktop
and phone, and check that every number in P1 matches answer_key.py.
Open one pull request, list each check and its result, and say
anything you were not sure about. Then stop and wait for me.
```

- **Agent produced:** A pull request (#8):
  - a light and dark mode button;
  - standard OpenStreetMap tiles with no API key, darkened by a CSS filter in dark mode;
  - clearer map markers;
  - tables that fit a phone screen;
  - the exact Q7 to Q10 headings;
  - the Insights section, P1 and P2;
  - a Data and methods paragraph on the garage, basement and fireplace filters.

  Every P1 number was checked against `answer_key.py`. While writing P1, the agent found that with the price scope, Charlottesville, VA (23.8%) has a larger Q2 gap than Athens, GA (23.1%). Because its sandbox could not load map tiles, it described what I should see on the live map.
- **Checked or changed:** I reviewed the Files changed, merged it, and checked the live site, including the map. In my next prompt I asked for two fixes I found:
  - P2 barely compared the agent with a notebook;
  - in Explore, the minimum price box showed "10000" while the maximum showed "5,000,000".

## 2026-12-14: Design round 1, typography, color palette, layout and spacing (PR #9)

- **Asked:**

```
PR #8 is merged. Update your branch from main. We now start the design
rounds. Do design round 1 only, as its own pull request titled
"Design round 1: typography, color palette, layout and spacing".
Do not change how any number is computed, and do not edit data/.

0. Two small fixes first:
   a) P2 (Insights) barely compares with a notebook. Add two or three
      sentences that compare directly with doing the analysis myself
      in pandas or SQL in a Jupyter notebook: in a notebook I would
      write every groupby and median myself and see each step and
      table, which is good for a quick one-off answer and makes me
      understand the data deeply; with the agent I describe what I
      want and then check its output, which is faster but means I must
      verify every number. Also say that building the filters, the map,
      the shareable link and dark mode from a notebook would be much
      harder, because a notebook produces static output, not an
      interactive website. Keep P2 at 300 words or fewer, trimming
      other sentences if needed. Keep my stated preference. Do not add
      events that did not happen.
   b) Explore: the minimum price box shows "10000" while the maximum
      shows "5,000,000". Make all number boxes use the same format.

1. Typography: keep one free Google Font family (or pair it with one
   more for headings). Set a clear type scale so headings, body text,
   captions and numbers are easy to tell apart, with comfortable line
   length and line height.
2. Color palette: define a small named palette at the top of the CSS
   (for example one accent for answers, one highlight for a selected
   item, and a few neutrals), with light and dark values, and use it
   everywhere: charts, map markers, controls, buttons and links. Answer
   cities stay in the accent color and others in a quiet color.
3. Layout and spacing: a consistent spacing scale, a readable max width,
   aligned elements, and clear separation between sections. Make the
   page header and the Q1 to Q10 / Insights / Explore / Data and methods
   navigation look finished (for example a sticky or compact nav that
   works on a phone).

Keep every existing test passing and add checks for anything new. Take
before and after screenshots on desktop and phone in both modes, and
look at them yourself. In the pull request, write a short list of what
changed in this round, and show me the new P2 text in full. Then stop
and wait for me.
```

- **Agent produced:** A pull request (#9):
  - P2 now compares directly with a pandas or SQL notebook, at 299 words;
  - all money boxes use one format with commas;
  - a type scale, a named color palette with light and dark values, and a spacing scale;
  - a page header and a sticky section bar that collapses into a "Sections" button on phones.

  It included before and after screenshots and the full new P2 text.
- **Checked or changed:** I reviewed the Files changed and the new P2, merged it and checked the live site. In my next prompt I asked for fixes to two problems I found. Many charts left a large empty area because the value axis ran far past the largest value; in Q7, the right half of the chart was empty. The map tooltip was cut off at the edge of the map, for example "Charlottesville, VA: 0 sales with the othe...".

## 2026-12-14 to 2026-12-15: Design round 2, chart finish, tooltips and controls (PR #10)

- **Asked:**

```
PR #9 is merged. Update your branch from main. Do design round 2 only,
as its own pull request titled "Design round 2: chart finish, tooltips
and controls". Do not change how any number is computed, and do not
edit data/.

1. Chart finish, for all 14 charts:
   - Every chart has a title and axis labels with units.
   - All numbers on axes, labels and tooltips are formatted
     ($410,000, 7.6%, 27 days, 2.7 mi), never raw like 410000 or
     0.0755.
   - No labels overlap or get cut off, on desktop and on a phone.
   - Key values are labeled on the chart or shown in the tooltip.
   - Answer cities or campus areas use the accent color, and the rest
     use the quiet color.
   - Wasted space: many charts, not only Q7, leave a large empty area
     because the value axis runs far past the largest value (in Q7 the
     right half of the chart is empty). Check all 14 charts one by one
     (bars, columns, the histogram and the Explore charts). Make each
     value axis end just past its largest value, so the data uses the
     full width or height, while keeping value labels fully visible.
     List in the pull request which charts you changed.
2. Tooltips: chart tooltips and map tooltips match the site's style
   (font, colors, corner radius, padding) in both light and dark mode.
   Fix the map tooltip being cut off at the edge of the map (for
   example "Charlottesville, VA: 0 sales with the othe..."): keep
   tooltips fully inside the map and short enough to read on a phone.
3. Controls: every dropdown, number box, the range slider, the theme
   button and all other buttons are styled to match the site, not left
   as browser defaults. Buttons and controls respond on hover, and
   keyboard focus is clearly visible (a focus ring that is visible in
   both modes). Sortable table headers keep proper SVG icons that show
   the sorted column and direction.

Keep every existing test passing and add checks for anything new
(formatted tick labels, tooltip colors in both modes, focus rings,
hover states, and that each chart's data fills most of its width or
height). Take before and after screenshots of every chart and the
controls on desktop and phone in both modes, and look at them
yourself. In the pull request, write a short list of what changed in
this round. Then stop and wait for me.
```

- **Asked (after the session stopped partway):**

```
Something went wrong while you were working. Please continue from where you left off.
```

- **Agent produced:** A pull request (#10):
  - a shared chart file, `assets/charts.js`, so every value axis ends just past its largest value; the data now fills 96 to 98% of each axis;
  - a title, axis titles with units, and formatted tick labels on all 14 charts;
  - chart and map tooltips in the site's style, with map tooltips kept inside the map;
  - styled controls with hover states and a visible focus ring.

  It listed each chart it changed, with before and after numbers.
- **Checked or changed:** The agent's new tests found a real bug that was already on the live site. Hovering a bar in Q1 to Q5 showed Q6's data in the tooltip, because the tooltips read the variables of the last chart drawn. The agent fixed it so each tooltip's text is built when its chart is drawn, and added a test that each answer bar's tooltip shows the same value as its label. The session also stopped partway through this round. I asked the agent to continue, and it finished the round. I reviewed the Files changed, merged it and checked the live site. In my next prompt I listed consistency problems I found, such as the Q8 chart's lowercase "city" axis title and "Median days on market (days)", which says "days" twice.

## 2026-12-15: Design round 3, finishing touches and final review (PR #11)

- **Asked:**

```
PR #10 is merged. Update your branch from main. Do design round 3
only, as its own pull request titled "Design round 3: finishing
touches and final review". Do not change how any number is computed,
and do not edit data/.

1. Finishing touches:
   - A clear loading message while the data loads, for the whole page
     (not only Explore), and a friendly message if the data fails to
     load.
   - A friendly message wherever filters or settings match no sales
     (Explore, the comparison, the table, and Q7 to Q10).
   - A real page title in the browser tab and a simple favicon.
   - A short footer with the data citation, "Built with Claude Code"
     and a link to the GitHub repository.
2. Consistency review of the whole page, then fix what you find:
   - Capitalization of headings, labels, buttons and axis titles
     follows one style. For example the Q8 chart's category axis title
     is lowercase "city" while its value axis title is capitalized.
   - Axis titles do not repeat the unit: "Median days on market
     (days)" says "days" twice. Check every chart for this.
   - The same thing always has the same name (for example "campus
     area", "price scope", "days on market", "miles to campus").
   - Units and number formats are the same everywhere ($410,000,
     7.6%, 27 days, 2.7 mi).
   - Q8 and Q7 must show the number of sales used for every city
     (in the tooltip and in the table view), as the questions ask.
   - No leftover template or placeholder text anywhere on the page or
     in the README, and no unused files in assets/.
3. Final review as a grader would see it. Open the page fresh on
   desktop, tablet and phone widths, in light and dark mode, and go
   through every section. Fix anything that looks unfinished: spacing,
   alignment, cut-off text, contrast, or controls that look different
   from the rest.

Then run every test suite and check_dashboard.py again, and confirm
that every Q1 to Q6 answer on the page still matches answer_key.py and
that Q7 to Q10 still match at several settings. Take final screenshots
on desktop, tablet and phone in both modes and look at them yourself.
In the pull request, write a short list of what changed in this round.
Then stop and wait for me.
```

- **Agent produced:** A pull request (#11):
  - a loading message for the whole page, and a friendly message with a reload button if the data fails to load;
  - no-match messages for the city table and the comparison cards;
  - a page title, a favicon and a footer;
  - one name for each thing ("price scope" everywhere except the quoted Q2 question), units named once in axis titles, and "mi" for distances;
  - "sales used" in the Q8 tooltip.

  From its own screenshots at tablet width, the agent found that the section links wrapped onto two rows. It switched tablets to the "Sections" button. Every test suite and `check_dashboard.py` passed.
- **Checked or changed:** I reviewed the Files changed, merged it and checked the live site.

## 2026-12-15: Final, README and agent log for Part 2 (this pull request)

- **Asked:**

```
PR #11 is merged. Update your branch from main. Do the final step only,
as its own pull request titled "Final: README and agent log for Part 2".
Change only README.md and AGENT_LOG.md. Do not edit index.html,
assets/, scripts/ or data/.

1. README.md: rewrite it for people who visit the repository, for the
   finished Part 2 site. Keep the title "Which college town is the best
   deal?" and make sure there is no template "Start here" section or
   placeholder text. Include:
   - What the site answers: one line per question Q1 to Q10 with the
     answer for Q1 to Q6 (matching the live site exactly), and a note
     that Q7 to Q10 are computed in the browser from the visitor's
     settings.
   - The Insights section (P1 and P2) in one or two sentences.
   - The features: filters and key numbers, map, miles slider, garage /
     basement / fireplace filter, shareable link, comparison, sortable
     table, light and dark mode, Data and methods.
   - The live site link: https://deelaw98.github.io/college-town-home-sales/
   - How it was built: Claude Code on the web, model Opus 5.5, one pull
     request per step, plus three design rounds (PRs #9, #10, #11).
   - The data rules in short (price scope, days on market, blanks,
     ties, listing_id), how to rerun the scripts and tests, and the
     data citation.
   Check every number against answer_key.py before writing it.

2. AGENT_LOG.md: keep the existing Part 1 entries exactly as they are.
   Add one dated entry per Part 2 pull request (#5 to #11, and this
   one), in the same format: Asked / Agent produced / Checked or
   changed. For "Asked", paste my prompt exactly as I sent it if you
   still have it in this session; if you only have part of it, paste
   what you have and write "(shortened)". Include these real problems
   and how they were caught:
   - PR #5: the Q7 to Q10 functions were guesses because the first
     prompt did not include the exact question text; I sent the exact
     wording in the next step.
   - Step 2 was ready before PR #5 was merged, so the agent stopped
     and asked how to proceed, and I merged #5 first.
   - Step 3: the live map showed "API KEY REQUIRED" on every CARTO
     tile. I found it on the live site, because the agent's sandbox
     could not load tiles, and step 4 switched to OpenStreetMap tiles.
   - The garage columns disagree (has_garage never blank, garage_spaces
     blank on 12,225 rows); the agent flagged it and I chose to treat
     blank garage_spaces as Unknown.
   - Design round 2: the agent's tests found that hovering a bar in
     Q1 to Q5 showed Q6's data in the tooltip, and it fixed it.
   - I reviewed each pull request's Files changed and checked the live
     site after each merge.
   Do not add events that did not happen.

Open one pull request and stop and wait for me.
```

- **Agent produced:** A pull request that changes only `README.md` and `AGENT_LOG.md`:
  - `README.md` is rewritten for visitors to the repository.
  - `AGENT_LOG.md` gets one entry per Part 2 pull request, with each of my prompts copied exactly from the session.
- **Checked or changed:** The agent checked every Q1 to Q6 number in the README against the output of `scripts/answer_key.py` and against the answers the page shows. My own review of this pull request comes next.

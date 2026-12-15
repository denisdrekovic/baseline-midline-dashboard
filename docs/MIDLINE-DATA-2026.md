# Midline 2026 data: source, mapping and limits

**Date:** 15 December 2026 (first version 1 December 2026)
**Replaces:** the Heurista-only conversion of 1 December 2026, and before it the synthetic midline that `scripts/generate-midline.ts` used to jitter out of the baseline.

## Source

The midline round holds the real 2026 survey. Since 15 December 2026 every analytical value comes from the analyst's final household file, the same file the midline report is written from, so the dashboard and the report agree without any recalculation here:

| | |
|---|---|
| Final household file | `Midline_Household_Data_Final_2026-12-02.csv` (I4DI, 2 December 2026; 2,158 households, 426 variables, with the codebook `Midline_Codebook_2026-12-02.xlsx`) |
| Heurista export | study "Midline Survey: Mint Farming & Livelihood Outcomes Assessment (2026)", exported 1 December 2026; used only for coordinates, block and village names and the raw answers behind the Midline tab |
| Join | 1,547 households by the trailing household id, 610 by a fingerprint of age, gender, caste, household size, programme history and crop areas, 1 by village after an ambiguous fingerprint; 0 unmatched, 0 Heurista-only |
| Exchange rate | 0.01047 USD per INR, the file's own rate for every `*_usd` variable |
| Converter | `scripts/build-midline.ts <final-household.csv> <heurista-data.csv>` writes `src/data/rounds/midline/` (`farmers.json`, `aggregates.json`, `crops/*.json`, and `extras.json` with the midline-only measures keyed by farmer id, served by `/api/data/extras`) |

The raw files are kept outside the repository because the Heurista export carries names, phone numbers and GPS points. The committed midline files carry no direct identifiers: names are `Farmer <id>`, coordinates are rounded to two decimals (about a kilometre, enough for the village map), and the Heurista response key, the midline id and the 2024 household code are not included. The converter refuses to run if a name, phone, key or respondent column reaches the output. The 2024 baseline file was de-identified the same way on 1 December 2026, with `Farmer <id>` where the id is the baseline household id (the trailing number of the programme's household code, for example 1299 in 01-01-001-1299). The same id identifies a household in both rounds.

## Benchmark

The headline Above LIB flag for 2026 is the final file's `aboveLIB_study`: the LIB study 2026 benchmark of INR 433,504 a year for a six-person household (4 adults and 2 children, October 2026 prices, I4DI, 28 October 2026), divided by six and multiplied by the household's size, with no deflation to the recall window (codebook rule of 10 November 2026). In USD at the file's rate that is 4,538.79 for six. The 2024 flag uses the 2024 report's benchmark of USD 5,439 for six (the October 2022 Anker figure at 2024 prices) scaled the same way, which is the rule behind the file's `bl_aboveLIB_2024` and reproduces the report's 2024 rates (T-1 13.6 %, T-2 65.0 %, Control 3.3 %; 330 of 2,579 overall, 12.8 %). The flat USD 5,439 is not used anywhere.

The Midline tab also shows four sensitivity readings from the same file: the flat INR 433,504 for every household, the 2024 benchmark held constant, the 2022 benchmark at 2026 prices (INR 494,270 for six) and the provisional USD 5,996 figure the dashboard used between 1 and 15 December 2026.

## Sample

| | Households |
|---|---:|
| Total | 2,158 (all in the report's analysis sample) |
| T-1 (legacy, joined 2017-18) | 632 |
| T-2 (new intake, 2024 or after) | 661 |
| Control | 865 (627 T-1 type, 238 T-2 type) |
| Interviewed at the 2024 baseline (panel) | 1,013 |
| New in 2026 | 1,145 |
| Women's module answered by an adult woman | 1,930 |
| Carrying Heurista's automated "suspect" flag | 731 (a platform quality status; the analyst's file does not use it) |
| Income missing a component | 27 |
| Negative net income | 23 (reviewed household by household and kept) |

The panel list is the codebook's own (1,013 keys). The earlier Heurista-only conversion linked 989, because the platform's panel flag was blank for 24 Control households in three villages; the final file's frame flags are the newer ones. Every panel household links to a baseline record and sits in the same study group in both rounds. Panel records keep their baseline `id`; households new in 2026 get ids from 100001 upward.

The by-arm check numbers in the codebook (households, mean and median net income in rupees, share at or above LIB) reproduce exactly from the committed files: T-1 632 households, median INR 151,130, 14.08 % above; T-2 661, INR 459,509, 58.25 %; Control-T1 627, INR 134,040, 5.74 %; Control-T2 238, INR 280,467, 21.43 %.

The midline interviewed Barabanki only (the baseline had 114 Sitapur households) and records 17 blocks under their current names, so block and village filters differ between rounds by design. Enumerator spellings of the same block are folded.

## Field mapping

The converter follows `scripts/csv-to-baseline.ts` so the rounds compare like for like.

| Dashboard field | Final-file source | Note |
|---|---|---|
| `totalNetIncomeUsd`, `totalExpensesUsd`, `totalIncomeUsd` | `total_net_income_usd`, `total_expenses_usd`, `total_income_inr` × 0.01047 | the report's household income definition, after the cleaning rules of 19 to 28 October 2026 |
| `{crop}NetIncome` | `{crop}_net_income_usd` | 0 for non-growers, as at baseline; mint net income reconciles with `mint_expenses_inr_lastyr` for all 2,158 |
| `offFarmNetIncome`, `offFarmIncome`, `offFarmExpenses` | `netofffarm_income_usd`, `offfarm_income`, `expenses_offfarm` + `rent_paid` | |
| `livestockIncome`, `livestockExpenses` | `livestock_income_inr`, `livestock_expenses_inr` | |
| `netIncomeDaily`, `netIncomeDailyIndividual` | net income ÷ 365 (÷ household size) | USD/day, as at baseline |
| `resourcesIndex`, `productivityIndex` | `total_acre` ÷ 6; `mint_productivity_kgacre` ÷ 100 capped at 1 | the baseline definitions |
| `womenEmpowerment` | `women_empowerment` | 0 to 8 count over N7 to N14: N7 to N11 and N13 at "equal" or more, N12 (reversed) at 3 or less, N14 at "significant" or "complete" freedom; reproduces the file for 1,928 of 1,930 |
| `aboveLIB` | `aboveLIB_study` | see Benchmark |
| `incomeCategory` | `income_category_HH` relabelled | the baseline's wording |
| `useFinancialServices` | `acesstofinancesourcesyesno` | the codebook's like-for-like match to the baseline's `Use_financial_services` (the similarly named use variable is a different construct) |
| `accessSafetyNet` | `Acesssafetynet_blcomp` | baseline-comparable definition |
| `practiceAdoptRateMint`, `practiceAdoption` | `GAP_adoptionrate_mint`, `GAP_adoption_category` | 17 Tanager practices in 2026 against 31 generic ones in 2024, so the rates are not comparable across rounds |
| `womenQ1` to `womenQ8` | Heurista N7 to N14 as Likert strings | both rounds asked the same eight topics; N8, N9 and N14 were reworded in 2026 and N12's scale reversed, the score is a new series at midline, and the comparative Women tab compares only N10 to N13 on the analyst's instruction (children's education, family healthcare, community meetings, family assets) |
| `womenHours*`, `womenIncomeAmountUsd` | bucket midpoints; `women_contribution_USD` | |
| carbon fields | the baseline's component model with a fixed random seed | |
| `qualityOfLife`, `targetCropBenefit`, `timeChange`, `irrigationSession` | not asked in 2026 | null |
| `extras.json` → `midline.*` | see `MidlineExtras` in `src/lib/data/types.ts` | the four-arm label, panel and cohort flags, every benchmark reading, the household's own 2024 record, the Common Core indicators, and everything the 2026 round measured that 2024 did not |
| `name`, `lat`, `lon` | `Farmer <id>`; GPS to 2 decimals | public repository, see above |

### Crop files

One record per grower, with farmer id and group, yield per acre (kg for mint, quintals for rice, potato and mustard; wheat has no area in the midline), area, revenue, season cost and net income, all in USD.

## Headline numbers written by the converter (verification run, 15 Dec 2026)

- At or above the LIB study 2026 benchmark: 561 of 2,158 households, 26.0 % (2024 baseline: 330 of 2,579, 12.8 %, against the report's 2024 benchmark of USD 5,439 for six by household size).
- Mean household net income INR 308,814 (USD 3,233); median INR 228,105 (USD 2,388).
- Growers: mint 2,158, rice 2,148, mustard 1,637, potato 1,300, wheat 1,227.
- Panel: 605 of 1,012 households with both incomes earned more in 2026 than in 2024 in rupees.

## LIB calculator

The calculator anchors on the active round: with the midline selected it projects from the 2026 incomes, shows 2024 as a reported point from the baseline file, and starts the T2 intake and offboarding schedules in 2027. Without an Annual Lock, the benchmark for the anchor year is the round's own (2024: USD 4,980 for six; 2026: USD 4,538.79 for six, the LIB study figure at the file's rate). When an Annual Lock exists it wins, as before.

## Limits to keep in mind

- The 2026 income measure is broader than 2024's (value of all output including home consumption, itemised costs, PDS rations valued as income), so part of the panel rise is definitional. The comparative view says so.
- T-2 at midline is mostly new households (533 of 661 were not in the 2024 sample), so the fall in its share above LIB between rounds is composition, not impact. Treatment effects belong to the report's matched estimates; the dashboard's group differences are descriptive.
- Training provider, quality of life, crop benefit and time saved were not asked in 2026.
- The population constants behind the calculator's supply-shed projection (T-1 and T-2 farmer counts, supply-shed size, extrapolation rate) are programme figures from June 2026 awaiting confirmation from Mars or Tanager.

# Spec 07 — Pricing & public holidays (UC-07, UC-20, UC-21)

**Sources:**
- PA2 FR-05, FR-07, FR-22, FR-23; BR-13, BR-15 – BR-18; UC-04 step 3c, UC-07, UC-17 step 7, UC-20, UC-21; AC-02.1, AC-02.2, AC-03.2, AC-06.6, AC-06.7
- PA3 PricingService, PriceList, PublicHoliday, tables `price_lists` and `public_holidays`, §8 even rate
- PA4 TC-F03-02, EP-24 – EP-28, DT-4
- DECISIONS D-05, D-23

## 1. Domain
**`PriceBand`** is `NORMAL`, `PEAK` or `WEEKEND`.

**`PriceList`** — `{courtId, rates: {NORMAL, PEAK, WEEKEND}: Money}`.
- `DEFAULT_RATES` are 80 000 / 120 000 / 120 000 VND (BR-16).

**Rate validation** (UC-20 step 4, PA3 §8, EP-28):
- Valid: an integer with 2 ≤ rate ≤ 2 147 483 646 that is even.
- Anything else → "Giá phải là số nguyên dương, chẵn (VND)" (proposed, D-23). A non-number → "Vui lòng nhập một số".

**`priceBandOf(blockStart, isHoliday, policy)`** (UC-07 step 5, DT-4):
1. `WEEKEND` if the venue weekday is Saturday or Sunday, or the venue date is a public holiday.
2. Otherwise `PEAK` if `peakStart ≤ local minute < peakEnd`. The peak period comes from `booking_settings` (default 17:00 – 21:00).
3. Otherwise `NORMAL`.

**`calculatePrice(range, priceList, holidays, policy)`**:
- Splits the range into 30-minute blocks.
- Each block costs half the hourly rate of its band (UC-07 step 6).
- The total is the sum of the blocks (BR-17).

## 2. Application — `PricingService`
**Price calculation**
- `quote(courtId, range)` (UC-07) reads the court's current rates, the holidays on the range's local dates and the current policy, then returns `Money`.
- E1: a missing price list is an internal error, so no price is returned. Module 09 calls this inside the booking transaction and stores the result (BR-18).

**Price list (UC-20)**
- `priceListView(courtId)` → `{courtId, normal, peak, weekend, peakStart, peakEnd}`. The periods are shown for reference only.
- `updatePriceList(courtId, {normal, peak, weekend})`:
  - All three rates are validated together; nothing is saved on any error (A1).
  - An unknown court → 404.
  - Existing bookings keep `total_price_vnd` (BR-18): only `price_lists` changes.

**Public holidays (UC-21)**
- `holidays()` → sorted list of `{date: "YYYY-MM-DD", name}`.
- `addHoliday(date, name?)`:
  - An invalid date → field `date`: "Ngày phải hợp lệ theo định dạng DD/MM/YYYY" (proposed; the API carries ISO dates and the web form converts).
  - A duplicate → field `date`: "Ngày này đã có trong danh sách" (proposed).
  - `name` is optional and at most 120 characters.
- `removeHoliday(date)`: an unknown date → 404.

**Court creation (UC-17 step 7)** — `CourtService.create` inserts the three default rates in the same transaction as the court.

**Catalog (UC-04 step 3c, AC-02.1)**
- Each entry adds `rates: {normal, peak, weekend}` in VND.
- A court without a price list fails the whole catalog (UC-04 E1: no partial data).

## 3. HTTP
| Endpoint | Auth | Response |
|---|---|---|
| GET `/api/v1/admin/courts/:id/price-list` | Admin | 200 `{priceList}`; 404 |
| PUT `/api/v1/admin/courts/:id/price-list` `{normal, peak, weekend}` | Admin | 200 `{priceList}`; 400 with `fields`; 404 |
| GET `/api/v1/admin/public-holidays` | Admin | 200 `{holidays}` |
| POST `/api/v1/admin/public-holidays` `{date, name?}` | Admin | 201 `{holiday}`; 400 |
| DELETE `/api/v1/admin/public-holidays/:date` | Admin | 204; 404 |
| GET `/api/v1/courts` | public | catalog entries now include `rates` |

The price preview for Players (`POST /bookings/quote`) is module 09. Module 07 verifies the price at the service level.

**Seed:** the default rates for the seed courts.

## 4. Acceptance criteria
| ID | Criterion | Source |
|---|---|---|
| S07-1 | DT-4 / EP-24: Mon 16:30 Normal, 17:00 Peak, 20:30 Peak, 21:00 Normal; Sat, Sun and a weekday holiday → Weekend all day | BR-15 |
| S07-2 | EP-25 totals with default rates: Mon 09/11 16:30 – 17:30 = 100 000; 20:30 – 21:30 = 100 000; 16:30 – 18:00 = 160 000; 20:00 – 22:00 = 200 000; Fri 06/11 10:00 – 11:00 = 80 000; Sat 07/11 09:00 – 10:30 = 180 000; Sun 08/11 10:00 – 11:00 = 120 000; Mon 16:00 – 18:00 = 200 000 | AC-03.2, TC-F03-02, BR-17 |
| S07-3 | EP-28 rates: −2, 0, 1, 3, 2.5 and "80000" rejected; 2, 80 000 and 120 000 accepted; all fields are reported together and nothing is saved | UC-20 A1, D-05 |
| S07-4 | Normal → 90 000: Thu 12/11 10:00 – 11:00 quotes 90 000 | AC-06.6 |
| S07-5 | Peak → 150 000: the catalog shows 150 000; an existing booking's `total_price_vnd` is unchanged; Tue 10/11 18:00 – 19:00 quotes 150 000 | AC-02.2, AC-03.6, BR-18 |
| S07-6 | Holiday Mon 16/11: 10:00 – 11:00 quotes 120 000; after removal, 80 000; adding a duplicate → 400; removing an unknown date → 404 | AC-06.7, EP-27, UC-21 A1/A3 |
| S07-7 | A new court has the default rates, and the catalog shows `rates` for every active court | UC-17 step 7, AC-02.1 |
| S07-8 | Non-Admin → 403; Guest → 401 for the price-list and holiday endpoints | FR-03 |

# Prices

Every price in the app is an estimate, and the app says so. One function adds up a trip: `routeCost()` in
`src/budget.js`. The numbers are in `data/costs.json`, in US dollars.

## Getting there

A flight starts from a curve: distance to a usual round-trip economy fare. The curve only reaches a big
airport, so a place past one carries what the last stretch adds. All are for one person, there and back,
`[thrifty, comfortable]`.

- `hop`: the small plane past the hub (or the train or bus people take instead). Added when home is more than
  `hopKm` away; from closer there is usually a direct flight, which the curve already covers.
- `air`: no road or rail goes there, or nobody takes it. The hop is paid from anywhere, and the place is never
  "a bus from home".
- `land`: no airport of its own. The bus, train or boat from the nearest one, added to every flight.
- `rough`: a `land` stretch that costs that much from close by too.
- `car`: you need a rental car there. Nobody rents one who drives from home.
- `via`: how you get there, in the math sheet. Needed beside every `hop` and `land`.

Inside a trip (`hopUSD`), half of it is one way. In one country the small plane is the flight, so its fare is
the least the ride costs. From abroad it comes on top.

### What was checked, December 2026

Typical round trips on Kayak, in US dollars unless said:

| Route                           | Typical        | Average |
| ------------------------------- | -------------- | ------- |
| Arusha to Seronera (Serengeti)  | 325 to 404     | 358     |
| Johannesburg to Maun (Okavango) | 457 to 575     | 489     |
| Recife to Fernando de Noronha   | 162 to 279     | 209     |
| Oslo to Leknes (Lofoten)        | 316 to 449     | 377     |
| Sydney to Uluru                 | 335 to 501     | 407     |
| Perth to Broome                 | 324 to 480     | 397     |
| Delhi to Leh                    | 141 to 217     | 179     |
| Buenos Aires to El Calafate     | 189 to 381     | 266     |
| Buenos Aires to Ushuaia         | 188 to 348     | 251     |
| Copenhagen to the Faroe Islands | 311 to 434     | 373     |
| Nairobi to Lamu                 | 143 to 204     | 161     |
| Lima to Iquitos                 | 119 to 175     | 146     |
| Manila to El Nido               | 228 to 377     | 294     |
| La Paz to Uyuni                 | 270 to 341     | 308     |
| Bali to Labuan Bajo             | 129 to 167     | 147     |
| Oslo to Tromsø                  | 184 to 291     | 230     |
| Helsinki to Rovaniemi           | 174 to 273     | 212     |
| Santiago to Puerto Natales (C$) | 259 to 509     | 361     |
| Johannesburg to Hoedspruit (R)  | 3,516 to 5,058 | 4,335   |

Also: small planes from Maun to a camp US$300 to 500 a person (Wilderness); Nairobi to the Maasai Mara from
US$426 return (Expedia); Entebbe to Kihihi for Bwindi US$783 return on average (Trip.com); Chengdu to Lhasa
US$130 to 410 one way, and US$112 to 140 a day for a small-group tour (gototibet.com).

A through ticket costs less than two bought apart, so a `hop` sits below the fare on its own. **Every place not
in this list was set by judgement** from how you get there and fares like these. Correct one when you find a
real price.

## Driving from home

`drive` prices the car, not each person: road kilometres (`data/weekend.json`) x litres x the home country's
pump price (March 2026), five to a car. The high end adds tolls and parking. A car ferry or tunnel is a fare for
the car. A route goes by your own car only if its first and last stop are drives from home and every ride
between is short enough; otherwise it is priced by train or bus, with a rental where one is needed.

Where the train is about as quick, the estimate is for the train, and the math sheet also says what the car costs.

## Park passes, one car, one room

`data/roads.json` (`passes`) holds what the parks on a route charge at the gate; `parkPasses()` in
`src/budget.js` turns it into one line of the cost and the Park pass row of Ready to go.

- **Canada** charges by the day, per adult or per car of up to seven; a year's Discovery Pass wins from
  about a week. Under 18s are free. The free summer weeks are dates in the data (`free`), and only
  count when the whole trip sits inside them.
- **The US** charges per car at each park, for a week. Visitors from abroad pay more: a pass of their
  own, or an amount per adult at the busiest parks.
- With children along, two of the party count as adults, and up to four share one family room in
  Canada and the US. Friends still take a room for every two.
- A trip that rents its car at both ends of a hop pays no fare for that hop. The car is per car, not
  per person.

**Look again every year**: the free dates, the pass prices, and the day the Lake Louise and Moraine Lake
shuttle seats open (`BW_SHUTTLE` in `src/bookwhen.js`).

## A bed instead of a room

One traveller can price a **hostel bed** (`style: 'hostel'`, one person only). It is `dorm.share` in
`data/costs.json`, about a third of a thrifty double: the middle of 59 cities compared with Hostelz medians,
December 2026. It is one share for the whole world, so correct it by city when real prices are found.

A night train or bus takes one hotel night off and puts its own fare on that hop.

## A camper van

`data/van.json`, New Zealand only (`vnCost`, `vnSite`): the van by the day and season, half as much again
for more than two people, one van for up to six; fuel and the diesel road charge by the kilometre with a
quarter more for the days around town; the fee for another city; the ferry for the van and two. Van,
fuel, campsite and ferry prices are our estimates from rental and comparison sites, and are said to be. The
road charge and one-way fees are from Britz and maui's 2026-27 price sheets. Nights in the van replace hotel
nights and hops between cities; the first night stays a hotel.

## Ski days

`data/ski.json` holds what a resort or a shop published for a day: the lift pass, skis with boots, and a
first-timer's lessons. Passes and skis count for everyone who skis on each ski day (`swCost`), lessons for the
beginners. `sure: false` means the resort shows its price only for your dates: the sheet says so. What has no
price here is left out and named, not guessed.

## Safari days

`data/safari.json` holds what a day in a safari park adds: one vehicle with its driver-guide for up to six of
you (`jeep`, US$ a day, not on the day you arrive or leave), and the park's own fee by month (`fee`) where it
changes through the year. The daily money already holds the year's average fee, so only the difference is
added. The vehicle's price is a typical one, not a quote: many camps sell the drives with the bed.

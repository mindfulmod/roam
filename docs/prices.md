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

| Route | Typical | Average |
| --- | --- | --- |
| Arusha to Seronera (Serengeti) | 325 to 404 | 358 |
| Johannesburg to Maun (Okavango) | 457 to 575 | 489 |
| Recife to Fernando de Noronha | 162 to 279 | 209 |
| Oslo to Leknes (Lofoten) | 316 to 449 | 377 |
| Sydney to Uluru | 335 to 501 | 407 |
| Perth to Broome | 324 to 480 | 397 |
| Delhi to Leh | 141 to 217 | 179 |
| Buenos Aires to El Calafate | 189 to 381 | 266 |
| Buenos Aires to Ushuaia | 188 to 348 | 251 |
| Copenhagen to the Faroe Islands | 311 to 434 | 373 |
| Nairobi to Lamu | 143 to 204 | 161 |
| Lima to Iquitos | 119 to 175 | 146 |
| Manila to El Nido | 228 to 377 | 294 |
| La Paz to Uyuni | 270 to 341 | 308 |
| Bali to Labuan Bajo | 129 to 167 | 147 |
| Oslo to Tromsø | 184 to 291 | 230 |
| Helsinki to Rovaniemi | 174 to 273 | 212 |
| Santiago to Puerto Natales (C$) | 259 to 509 | 361 |
| Johannesburg to Hoedspruit (R) | 3,516 to 5,058 | 4,335 |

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

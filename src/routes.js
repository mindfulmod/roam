// The ready-made routes behind #/country/<name> (src/country.js), written by hand: what a
// well-travelled friend would answer to "a week in Peru?" or "two weeks in the Balkans?".
//
// Each line is one route: cities in travel order, each with its full days. A day is kept for every
// move, so 'rome 3 florence 3' is a week. Lines go from short to long. A length with no line gets
// the longest shorter one, and the page says that covers it.
//
// Rules: one direction, never back past a place you left; two nights or more unless it is one big
// sight on the way; start where flights land; high places after lower ones. A route may cross a
// border when the country itself is small. Seasons are for months when the usual route is wrong
// (mountain roads shut, sea too cold, storms): [months, lines], each replacing its own length.
const ROUTES = {
  Albania: [
    'tirana 2 berat 2',
    'tirana 2 berat 1 ohrid 2',
    'berat 2 tirana 1 kotor 2 dubrovnik 2',
    'ohrid 2 berat 2 tirana 2 kotor 2 dubrovnik 2',
  ],
  Argentina: [
    'buenos-aires 2 puerto-iguazu 2',
    'buenos-aires 4 puerto-iguazu 2',
    'buenos-aires 3 el-calafate 2 el-chalten 3',
    'puerto-iguazu 2 buenos-aires 4 el-calafate 2 el-chalten 3',
  ],
  Australia: [
    'sydney 5',
    'sydney 3 melbourne 3',
    'melbourne 3 sydney 3 cairns 2',
    'melbourne 3 uluru 2 cairns 3 sydney 3',
  ],
  Austria: [
    'vienna 3 salzburg 1',
    'vienna 3 salzburg 3',
    'vienna 4 hallstatt 1 salzburg 3',
    'vienna 4 hallstatt 1 salzburg 3 innsbruck 3',
  ],
  Belgium: [
    'brussels 2 bruges 2',
    'brussels 2 ghent 1 bruges 2',
    'bruges 2 ghent 1 brussels 2 amsterdam 2',
    'bruges 2 ghent 2 brussels 2 rotterdam 1 amsterdam 3',
  ],
  Bolivia: [
    'la-paz 2 uyuni 2',
    'la-paz 3 uyuni 3',
    'sucre 3 uyuni 3 la-paz 2',
    'sucre 3 uyuni 3 la-paz 2 puno 3',
  ],
  'Bosnia and Herzegovina': [
    'sarajevo 2 mostar 2',
    'sarajevo 2 mostar 1 dubrovnik 2',
    'sarajevo 3 mostar 2 dubrovnik 3',
    'sarajevo 3 mostar 2 dubrovnik 3 split 3',
  ],
  Brazil: [
    'rio-de-janeiro 5',
    'rio-de-janeiro 4 paraty 2',
    'paraty 2 rio-de-janeiro 4 puerto-iguazu 2',
    'sao-paulo 2 paraty 2 rio-de-janeiro 4 salvador 3',
  ],
  Bulgaria: [
    'sofia 2 plovdiv 2',
    'sofia 3 plovdiv 3',
    'sofia 3 plovdiv 2 istanbul 3',
    'brasov 3 bucharest 2 sofia 3 plovdiv 3',
  ],
  Cambodia: [
    'siem-reap 5',
    'siem-reap 3 phnom-penh 3',
    'siem-reap 4 phnom-penh 2 kampot 2',
    'siem-reap 5 phnom-penh 3 kampot 4',
  ],
  Canada: [
    'toronto 3 niagara-falls 1',
    'toronto 3 montreal 3',
    'toronto 3 montreal 3 quebec-city 2',
    'toronto 3 ottawa 2 montreal 3 quebec-city 3',
  ],
  Chile: [
    'santiago 2 valparaiso 2',
    'santiago 2 san-pedro-de-atacama 4',
    'valparaiso 2 santiago 2 san-pedro-de-atacama 4',
    'san-pedro-de-atacama 4 valparaiso 2 santiago 2 puerto-natales 3',
  ],
  China: [
    'beijing 5',
    'beijing 4 xian 2',
    'beijing 4 xian 2 shanghai 2',
    'beijing 4 xian 2 guilin 3 shanghai 2',
  ],
  Colombia: [
    'bogota 2 cartagena 2',
    'medellin 3 cartagena 3',
    'bogota 2 medellin 3 cartagena 3',
    'bogota 2 salento 2 medellin 3 cartagena 4',
  ],
  'Costa Rica': [
    'la-fortuna 2 monteverde 2',
    'la-fortuna 3 manuel-antonio 3',
    'la-fortuna 3 monteverde 2 manuel-antonio 3',
    'la-fortuna 3 monteverde 2 manuel-antonio 5 san-jose-cr 1',
  ],
  Croatia: [
    'dubrovnik 2 split 2',
    'dubrovnik 2 hvar 2 split 1',
    'dubrovnik 3 hvar 2 split 3',
    'dubrovnik 3 hvar 2 split 2 plitvice 1 zagreb 2',
  ],
  Czechia: [
    'prague 3 cesky-krumlov 1',
    'prague 4 cesky-krumlov 2',
    'prague 4 cesky-krumlov 1 vienna 3',
    'prague 4 cesky-krumlov 1 vienna 3 budapest 3',
  ],
  Denmark: [
    'copenhagen 5',
    'copenhagen 3 stockholm 3',
    'copenhagen 3 oslo 2 stockholm 3',
    'stockholm 3 copenhagen 3 oslo 2 bergen 3',
  ],
  Ecuador: [
    'quito 3 otavalo 1',
    'quito 2 galapagos 4',
    'quito 2 banos 2 galapagos 4',
    'quito 3 banos 2 cuenca 2 galapagos 4',
  ],
  Egypt: [
    'cairo 2 luxor 2',
    'cairo 3 luxor 3',
    'cairo 3 aswan 2 luxor 3',
    'cairo 3 aswan 2 luxor 3 hurghada 3',
  ],
  Finland: [
    'helsinki 3 tallinn 1',
    'helsinki 3 tallinn 3',
    'helsinki 3 tallinn 3 riga 2',
    'helsinki 3 tallinn 3 riga 3 vilnius 2',
  ],
  France: [
    'paris 5',
    'paris 4 avignon 2',
    'paris 4 avignon 2 nice 2',
    'paris 4 lyon 2 avignon 2 nice 3',
  ],
  'French Polynesia': ['tahiti 1 bora-bora 3', 'tahiti 2 bora-bora 4', 'tahiti 4 bora-bora 5'],
  Georgia: ['tbilisi 5', 'tbilisi 3 yerevan 3', 'baku 2 tbilisi 3 yerevan 3'],
  Germany: [
    'berlin 3 dresden 1',
    'berlin 3 munich 3',
    'berlin 3 nuremberg 2 munich 3',
    'hamburg 2 berlin 4 nuremberg 2 munich 3',
  ],
  Ghana: ['accra 2 cape-coast 2', 'accra 3 cape-coast 3'],
  Greece: [
    'athens 2 santorini 2',
    'athens 3 santorini 3',
    'athens 2 naxos 3 santorini 3',
    'athens 3 naxos 3 santorini 2 chania 3',
  ],
  Guatemala: ['antigua-guatemala 2 lake-atitlan 2', 'antigua-guatemala 3 lake-atitlan 3'],
  Hungary: [
    'budapest 5',
    'budapest 3 vienna 3',
    'prague 3 vienna 2 budapest 3',
    'krakow 3 prague 3 vienna 2 budapest 3',
  ],
  India: [
    'delhi 3 agra 1',
    'delhi 2 agra 1 jaipur 2',
    'delhi 2 agra 1 jaipur 2 udaipur 2',
    'delhi 2 agra 1 jaipur 2 jodhpur 2 udaipur 3',
  ],
  Indonesia: [
    'ubud 2 bali 2',
    'ubud 3 bali 3',
    'ubud 3 lombok 3 bali 2',
    'yogyakarta 2 ubud 3 lombok 3 bali 3',
  ],
  Ireland: [
    'dublin 2 galway 2',
    'dublin 2 galway 1 killarney 2',
    'dublin 3 galway 2 killarney 3',
    'dublin 3 galway 3 killarney 3 cork 2',
  ],
  Italy: [
    'rome 3 florence 1',
    'rome 3 florence 3',
    'rome 4 florence 2 venice 2',
    'naples 2 rome 4 florence 3 venice 2',
  ],
  Japan: [
    'tokyo 3 hakone 1',
    'tokyo 3 kyoto 3',
    'tokyo 4 kyoto 3 osaka 1',
    'tokyo 4 kyoto 3 hiroshima 2 osaka 2',
  ],
  Jordan: ['amman 2 petra 2', 'amman 2 petra 2 aqaba 1', 'amman 3 petra 2 aqaba 3'],
  Kenya: [
    'nairobi 1 maasai-mara 3',
    'nairobi 2 maasai-mara 4',
    'nairobi 2 maasai-mara 3 mombasa 3',
    'nairobi 2 maasai-mara 3 mombasa 2 zanzibar 4',
  ],
  Laos: [
    'luang-prabang 3 vang-vieng 1',
    'luang-prabang 3 vang-vieng 1 vientiane 1',
    'luang-prabang 4 vang-vieng 2 vientiane 2',
    'luang-namtha 3 luang-prabang 4 vang-vieng 2 vientiane 2',
  ],
  Malaysia: [
    'kuala-lumpur 2 penang 2',
    'kuala-lumpur 3 penang 3',
    'kuala-lumpur 3 penang 3 langkawi 2',
    'malacca 2 kuala-lumpur 3 penang 3 langkawi 3',
  ],
  Mexico: [
    'mexico-city 5',
    'mexico-city 3 oaxaca 3',
    'mexico-city 4 puebla 1 oaxaca 3',
    'mexico-city 4 oaxaca 3 merida 2 tulum 2',
  ],
  Morocco: [
    'marrakech 3 essaouira 1',
    'marrakech 4 essaouira 2',
    'fez 2 merzouga 1 ouarzazate 1 marrakech 3',
    'fez 3 merzouga 1 ouarzazate 1 marrakech 3 essaouira 2',
  ],
  Namibia: [
    'windhoek 1 sossusvlei 3',
    'windhoek 1 sossusvlei 2 swakopmund 2',
    'windhoek 2 sossusvlei 3 swakopmund 3',
  ],
  Nepal: ['kathmandu 2 pokhara 2', 'kathmandu 3 pokhara 3', 'kathmandu 3 pokhara 4 lumbini 1'],
  Netherlands: [
    'amsterdam 3 rotterdam 1',
    'amsterdam 4 rotterdam 2',
    'amsterdam 4 utrecht 1 the-hague 1 rotterdam 1',
    'amsterdam 4 rotterdam 2 brussels 2 bruges 3',
  ],
  'New Zealand': [
    'queenstown 3 wanaka 1',
    'auckland 2 queenstown 4',
    'auckland 2 rotorua 2 queenstown 4',
    'auckland 2 rotorua 2 christchurch 1 franz-josef 1 queenstown 4',
  ],
  Norway: [
    'oslo 2 bergen 2',
    'oslo 3 bergen 3',
    'oslo 2 bergen 3 lofoten 3',
    'oslo 2 bergen 3 lofoten 4 tromso 2',
  ],
  Panama: [
    'panama-city 2 bocas-del-toro 2',
    'panama-city 3 bocas-del-toro 3',
    'panama-city 4 bocas-del-toro 5',
  ],
  Peru: [
    'lima 1 cusco 3',
    'lima 2 cusco 4',
    'lima 2 cusco 4 puno 2',
    'lima 1 paracas 1 arequipa 2 puno 2 cusco 4',
  ],
  Philippines: [
    'manila 1 el-nido 3',
    'manila 1 el-nido 5',
    'manila 1 el-nido 4 cebu 3',
    'manila 1 el-nido 4 cebu 3 boracay 3',
  ],
  Poland: [
    'krakow 2 warsaw 2',
    'krakow 3 warsaw 3',
    'krakow 3 warsaw 2 gdansk 3',
    'wroclaw 2 krakow 4 warsaw 2 gdansk 3',
  ],
  Portugal: [
    'lisbon 2 porto 2',
    'lisbon 3 porto 3',
    'lagos 2 lisbon 3 porto 3',
    'lagos 2 lisbon 3 porto 3 funchal 3',
  ],
  Romania: [
    'bucharest 2 brasov 2',
    'bucharest 3 brasov 3',
    'brasov 3 bucharest 2 sofia 3',
    'brasov 3 bucharest 3 sofia 3 plovdiv 2',
  ],
  Singapore: [
    'singapore 5',
    'singapore 4 malacca 2',
    'singapore 4 malacca 1 kuala-lumpur 3',
    'singapore 4 malacca 1 kuala-lumpur 3 penang 3',
  ],
  'South Africa': [
    'cape-town 5',
    'cape-town 3 kruger 3',
    'cape-town 4 stellenbosch 1 kruger 3',
    'cape-town 4 stellenbosch 2 knysna 2 kruger 3',
  ],
  'South Korea': [
    'seoul 3 busan 1',
    'seoul 4 busan 2',
    'seoul 4 gyeongju 1 busan 3',
    'seoul 4 gyeongju 2 busan 2 jeju 3',
  ],
  Spain: [
    'barcelona 2 madrid 2',
    'barcelona 3 madrid 3',
    'barcelona 3 madrid 2 seville 3',
    'barcelona 3 madrid 3 seville 3 granada 2',
  ],
  'Sri Lanka': [
    'kandy 2 ella 2',
    'kandy 2 ella 2 galle 1',
    'kandy 2 ella 3 galle 3',
    'kandy 3 ella 3 galle 4 colombo 1',
  ],
  Sweden: [
    'stockholm 5',
    'stockholm 3 copenhagen 3',
    'stockholm 3 copenhagen 3 oslo 2',
    'stockholm 3 copenhagen 3 oslo 2 bergen 3',
  ],
  Switzerland: [
    'lucerne 2 interlaken 2',
    'lucerne 1 interlaken 2 zermatt 2',
    'lucerne 2 interlaken 3 zermatt 3',
    'zurich 2 lucerne 2 interlaken 4 zermatt 3',
  ],
  Taiwan: [
    'taipei 3 jiufen 1',
    'taipei 4 hualien 2',
    'taipei 4 hualien 2 tainan 2',
    'taipei 4 hualien 3 kaohsiung 2 tainan 2',
  ],
  Tanzania: [
    'arusha 1 serengeti 3',
    'arusha 1 serengeti 2 zanzibar 2',
    'arusha 1 serengeti 3 zanzibar 4',
    'arusha 2 serengeti 4 zanzibar 6',
  ],
  Thailand: [
    'bangkok 2 chiang-mai 2',
    'bangkok 3 chiang-mai 3',
    'bangkok 3 chiang-mai 2 krabi 3',
    'bangkok 3 chiang-mai 3 krabi 3 koh-lanta 2',
  ],
  Tunisia: ['tunis 2 djerba 2', 'tunis 3 djerba 3'],
  Türkiye: [
    'istanbul 2 goreme 2',
    'istanbul 3 goreme 3',
    'istanbul 3 goreme 2 selcuk 3',
    'istanbul 3 goreme 2 antalya 2 pamukkale 1 selcuk 2',
  ],
  'United Arab Emirates': [
    'dubai 3 abu-dhabi 1',
    'dubai 4 abu-dhabi 2',
    'abu-dhabi 2 dubai 4 muscat 2',
  ],
  'United Kingdom': [
    'london 5',
    'london 4 edinburgh 2',
    'london 4 york 1 edinburgh 3',
    'bath 1 london 4 york 2 edinburgh 2 inverness 1',
  ],
  'United States': [
    'new-york 5',
    'new-york 4 washington-dc 2',
    'boston 2 new-york 4 washington-dc 2',
    'boston 3 new-york 4 philadelphia 1 washington-dc 3',
  ],
  Uruguay: [
    'colonia 2 montevideo 2',
    'colonia 1 montevideo 2 punta-del-este 2',
    'buenos-aires 4 colonia 1 montevideo 3',
    'buenos-aires 4 colonia 2 montevideo 3 punta-del-este 2',
  ],
  Uzbekistan: [
    'samarkand 2 bukhara 2',
    'samarkand 2 bukhara 2 khiva 1',
    'samarkand 3 bukhara 3 khiva 2',
  ],
  Vietnam: [
    'hanoi 3 halong-bay 1',
    'hanoi 2 halong-bay 1 hoi-an 2',
    'hanoi 3 halong-bay 1 hoi-an 2 ho-chi-minh-city 1',
    'hanoi 2 halong-bay 1 hue 2 hoi-an 3 ho-chi-minh-city 2',
  ],
  Iceland: ['reykjavik 5', 'reykjavik 7'],

  // ---------- Regions ----------
  'Southeast Asia': [
    'bangkok 2 siem-reap 2',
    'bangkok 3 siem-reap 3',
    'bangkok 3 siem-reap 2 hoi-an 3',
    'bangkok 3 siem-reap 2 hoi-an 3 hanoi 3',
  ],
  'East Asia': [
    'seoul 2 tokyo 2',
    'seoul 2 tokyo 4',
    'seoul 3 kyoto 2 tokyo 3',
    'taipei 2 seoul 3 kyoto 3 tokyo 3',
  ],
  'Central Asia': [
    'samarkand 2 bukhara 2',
    'samarkand 2 bukhara 2 khiva 1',
    'almaty 2 samarkand 3 bukhara 3',
    'almaty 3 samarkand 3 bukhara 3 khiva 2',
  ],
  'The Caucasus': ['tbilisi 5', 'tbilisi 3 yerevan 3', 'baku 2 tbilisi 3 yerevan 3'],
  'The Middle East': [
    'amman 2 petra 2',
    'petra 2 amman 1 dubai 2',
    'petra 2 amman 2 dubai 4',
    'cairo 3 petra 2 amman 2 dubai 4',
  ],
  Europe: [
    'london 2 paris 2',
    'london 3 paris 3',
    'london 3 paris 3 amsterdam 2',
    'paris 4 venice 2 florence 2 rome 3',
  ],
  Scandinavia: [
    'copenhagen 2 stockholm 2',
    'copenhagen 3 stockholm 3',
    'copenhagen 3 oslo 2 stockholm 3',
    'stockholm 3 copenhagen 3 oslo 2 bergen 3',
  ],
  'The Baltics': [
    'tallinn 2 riga 2',
    'tallinn 2 riga 2 vilnius 1',
    'tallinn 3 riga 3 vilnius 2',
    'helsinki 3 tallinn 3 riga 3 vilnius 2',
  ],
  'The Balkans': [
    'dubrovnik 2 kotor 2',
    'mostar 1 dubrovnik 2 kotor 2',
    'sarajevo 2 mostar 1 dubrovnik 2 kotor 2',
    'sarajevo 2 mostar 2 dubrovnik 2 kotor 2 tirana 2',
  ],
  'Central Europe': [
    'prague 2 vienna 2',
    'prague 2 vienna 1 budapest 2',
    'prague 3 vienna 2 budapest 3',
    'krakow 3 prague 3 vienna 2 budapest 3',
  ],
  'Belgium and the Netherlands': [
    'bruges 1 amsterdam 3',
    'bruges 2 brussels 1 amsterdam 2',
    'bruges 2 ghent 1 brussels 2 amsterdam 2',
    'bruges 2 ghent 2 brussels 2 rotterdam 1 amsterdam 3',
  ],
  'The Alps': [
    'lucerne 2 interlaken 2',
    'chamonix 2 zermatt 1 interlaken 2',
    'chamonix 2 zermatt 3 interlaken 3',
    'chamonix 2 zermatt 2 interlaken 2 lucerne 1 innsbruck 3',
  ],
  'The Mediterranean': [
    'barcelona 2 rome 2',
    'barcelona 3 rome 3',
    'barcelona 3 rome 3 athens 2',
    'barcelona 3 rome 3 athens 2 santorini 3',
  ],
  'Spain and Portugal': [
    'lisbon 2 seville 2',
    'lisbon 2 seville 1 madrid 2',
    'porto 2 lisbon 3 seville 3',
    'porto 2 lisbon 3 seville 2 madrid 1 barcelona 2',
  ],
  Andalusia: [
    'seville 2 granada 2',
    'seville 2 cordoba 1 granada 2',
    'malaga 2 granada 2 cordoba 1 seville 2',
    'malaga 2 granada 3 cordoba 1 seville 3 ronda 1',
  ],
  'Greek islands': [
    'naxos 2 santorini 2',
    'naxos 3 santorini 3',
    'athens 2 naxos 3 santorini 3',
    'athens 2 paros 2 naxos 3 santorini 4',
  ],
  Scotland: [
    'edinburgh 3 inverness 1',
    'edinburgh 2 inverness 1 isle-of-skye 2',
    'edinburgh 3 inverness 2 isle-of-skye 3',
    'edinburgh 4 inverness 2 isle-of-skye 3 glasgow 2',
  ],
  Tuscany: ['florence 3 siena 1', 'florence 4 siena 2', 'pisa 1 florence 4 siena 3'],
  Sicily: ['palermo 2 taormina 2', 'palermo 3 taormina 3', 'palermo 3 catania 2 taormina 3'],
  Bavaria: [
    'munich 3 fussen 1',
    'munich 3 fussen 1 rothenburg 1',
    'munich 3 fussen 1 rothenburg 1 nuremberg 2',
  ],
  'Southern Africa': [
    'cape-town 5',
    'cape-town 4 kruger 2',
    'cape-town 4 victoria-falls 2 okavango 2',
    'cape-town 4 kruger 3 victoria-falls 2 okavango 2',
  ],
  'East Africa': [
    'nairobi 1 maasai-mara 3',
    'nairobi 1 maasai-mara 2 zanzibar 2',
    'nairobi 1 maasai-mara 3 zanzibar 4',
    'nairobi 1 maasai-mara 3 serengeti 3 zanzibar 4',
  ],
  'South America': [
    'rio-de-janeiro 5',
    'buenos-aires 2 puerto-iguazu 1 rio-de-janeiro 2',
    'buenos-aires 3 puerto-iguazu 2 rio-de-janeiro 3',
    'lima 1 cusco 3 buenos-aires 2 puerto-iguazu 1 rio-de-janeiro 3',
    // Months: overland where the bus is the way people go, a flight where it is a day and a night.
    'lima 2 arequipa 3 cusco 5 puno 2 la-paz 3 uyuni 3 san-pedro-de-atacama 3 santiago 2',
    'rio-de-janeiro 5 puerto-iguazu 2 buenos-aires 4 santiago 3 san-pedro-de-atacama 3 uyuni 3 la-paz 4 puno 2 cusco 6 lima 2 quito 3 cartagena 3 medellin 4 bogota 3',
    // No Patagonia: from autumn its buses thin out and its inns shut. The Andes dry out instead.
    'rio-de-janeiro 4 paraty 3 puerto-iguazu 2 buenos-aires 5 mendoza 3 santiago 3 san-pedro-de-atacama 4 uyuni 3 sucre 3 la-paz 4 puno 2 cusco 7 arequipa 4 lima 3 huaraz 3 cuenca 3 banos 3 quito 4 cartagena 4 medellin 4',
  ],
  'Central America': [
    'antigua-guatemala 2 lake-atitlan 2',
    'antigua-guatemala 3 lake-atitlan 3',
    'antigua-guatemala 3 lake-atitlan 2 la-fortuna 3',
    'lake-atitlan 2 antigua-guatemala 3 la-fortuna 3 manuel-antonio 3',
  ],
  'The Caribbean': ['san-juan 5', 'san-juan 3 punta-cana 3', 'san-juan 4 punta-cana 5'],
  Patagonia: [
    'el-calafate 2 el-chalten 2',
    'el-calafate 2 el-chalten 4',
    'el-chalten 3 el-calafate 2 puerto-natales 3',
    'el-chalten 3 el-calafate 2 puerto-natales 3 ushuaia 3',
  ],
  Yucatán: [
    'merida 2 tulum 2',
    'merida 2 tulum 1 playa-del-carmen 2',
    'merida 3 bacalar 2 tulum 3',
    'merida 3 bacalar 2 tulum 3 holbox 3',
  ],
  Rajasthan: ['jaipur 2 udaipur 2', 'jaipur 2 jodhpur 1 udaipur 2', 'jaipur 3 jodhpur 2 udaipur 3'],
  'Australia and New Zealand': [
    'sydney 5',
    'sydney 3 queenstown 3',
    'melbourne 2 sydney 3 queenstown 3',
    'melbourne 3 sydney 4 queenstown 3 auckland 1',
  ],
  'US national parks': [
    'springdale 3 bryce 1',
    'springdale 2 bryce 1 page 2',
    'springdale 2 bryce 1 moab 3 page 1',
    'springdale 2 bryce 1 moab 3 page 1 flagstaff 3',
  ],
  'American Southwest': [
    'las-vegas 1 springdale 3',
    'las-vegas 1 springdale 2 page 2',
    'las-vegas 2 springdale 2 page 1 flagstaff 2',
    'las-vegas 2 springdale 2 bryce 1 page 2 flagstaff 3',
  ],
  California: [
    'san-francisco 3 monterey 1',
    'san-francisco 2 monterey 1 los-angeles 2',
    'san-francisco 3 monterey 1 los-angeles 4',
    'mariposa 2 san-francisco 3 monterey 1 los-angeles 2 san-diego 2',
  ],
  Hawaii: [
    'honolulu 5',
    'honolulu 3 maui 3',
    'honolulu 3 maui 3 hilo 2',
    'honolulu 4 maui 4 hilo 4',
  ],
  Florida: [
    'miami 3 key-west 1',
    'miami 2 everglades 1 key-west 2',
    'orlando 3 miami 3 key-west 2',
    'orlando 4 miami 3 everglades 1 key-west 3',
  ],
  'New England': ['boston 3 bar-harbor 1', 'boston 3 bar-harbor 3'],
  'Pacific Northwest': [
    'seattle 2 portland 2',
    'seattle 3 portland 3',
    'seattle 3 port-angeles 2 portland 3',
    'vancouver 3 seattle 3 port-angeles 2 portland 3',
  ],
  'Canadian Rockies': [
    'banff 3 jasper 1',
    'banff 4 jasper 2',
    'banff 3 jasper 2 vancouver 3',
    'banff 3 jasper 3 vancouver 3 victoria 2',
  ],
  'Thailand and Vietnam': [
    'bangkok 2 hanoi 2',
    'bangkok 3 hanoi 3',
    'bangkok 3 hoi-an 3 hanoi 2',
    'chiang-mai 3 bangkok 3 hoi-an 3 hanoi 2',
  ],
};
const WINTER = [11, 12, 1, 2, 3];
const ROUTE_SEASONS = {
  // Patagonia sleeps from May; the north is dry and sunny.
  Argentina: [
    [5, 6, 7, 8, 9],
    ['buenos-aires 3 puerto-iguazu 2 salta 3', 'buenos-aires 4 puerto-iguazu 2 salta 3 mendoza 2'],
  ],
  // The far north is wet and has stinging jellyfish; Uluru passes 40.
  Australia: [
    [12, 1, 2, 3],
    ['sydney 4 hobart 2 melbourne 2', 'sydney 4 hobart 2 melbourne 3 adelaide 2'],
  ],
  // Three months from north to south reach Patagonia in its spring; from south to north they leave
  // it in its summer and meet the Andes as they dry out.
  'South America': [
    [8, 9, 10],
    [
      'bogota 3 medellin 4 cartagena 4 quito 4 banos 3 cuenca 2 lima 3 arequipa 4 cusco 6 puno 2 la-paz 4 uyuni 3 san-pedro-de-atacama 4 santiago 3 bariloche 4 el-calafate 3 el-chalten 4 buenos-aires 5 puerto-iguazu 2 rio-de-janeiro 4',
    ],
    [11, 12, 1, 2],
    [
      'buenos-aires 5 ushuaia 3 puerto-natales 5 el-calafate 3 el-chalten 4 bariloche 4 pucon 3 santiago 3 san-pedro-de-atacama 4 uyuni 3 la-paz 4 puno 2 cusco 7 arequipa 4 lima 3 cuenca 3 quito 4 cartagena 4 medellin 4',
    ],
  ],
  Chile: [[5, 6, 7, 8, 9], ['valparaiso 2 santiago 3 san-pedro-de-atacama 4 uyuni 2']],
  // Island hotels and ferries close; Zagreb and Ljubljana have the lights.
  Croatia: [
    WINTER,
    [
      'zagreb 3 plitvice 1',
      'zagreb 3 ljubljana 3',
      'ljubljana 2 zagreb 3 split 3',
      'ljubljana 3 zagreb 3 split 3 dubrovnik 2',
    ],
  ],
  Finland: [
    WINTER,
    [
      'helsinki 2 rovaniemi 2',
      'helsinki 2 rovaniemi 4',
      'tallinn 2 helsinki 2 rovaniemi 4',
      'stockholm 3 tallinn 2 helsinki 2 rovaniemi 4',
    ],
  ],
  France: [
    [11, 12, 1, 2],
    [
      'paris 4 strasbourg 2',
      'paris 4 strasbourg 2 colmar 2',
      'paris 5 lyon 2 colmar 2 strasbourg 2',
    ],
  ],
  // Island hotels are shut and seas rough; ruins without heat or queues.
  Greece: [
    WINTER,
    [
      'athens 3 nafplio 1',
      'athens 3 nafplio 1 delphi 1',
      'athens 3 nafplio 2 delphi 1 meteora 1',
      'athens 3 nafplio 2 delphi 1 meteora 2 thessaloniki 2',
    ],
  ],
  // The plains are wet and very hot; the high desert of Ladakh is open.
  India: [
    [6, 7, 8],
    ['delhi 2 leh 4', 'delhi 3 agra 1 leh 4', 'delhi 3 agra 1 amritsar 2 leh 5'],
  ],
  // The desert passes 45; the north and the coast stay kind.
  Morocco: [
    [6, 7, 8],
    [
      'tangier 2 chefchaouen 2 fez 2 casablanca 1',
      'tangier 2 chefchaouen 2 fez 2 marrakech 2 essaouira 2',
    ],
  ],
  Norway: [
    [10, ...WINTER],
    [
      'oslo 1 tromso 3',
      'oslo 2 tromso 4',
      'bergen 2 oslo 2 tromso 4',
      'bergen 3 oslo 2 tromso 4 lofoten 2',
    ],
  ],
  // Inland passes 36; the north coast is at its best.
  Spain: [
    [7, 8],
    ['madrid 2 san-sebastian 3 barcelona 3', 'madrid 3 san-sebastian 3 barcelona 3 palma 2'],
  ],
  // Monsoon on the Andaman side; the Gulf islands are dry.
  Thailand: [
    [5, 6, 7, 8, 9],
    ['bangkok 3 chiang-mai 2 koh-samui 3', 'bangkok 3 chiang-mai 3 koh-samui 3 koh-tao 2'],
  ],
  // Floods around Hoi An and Hue.
  Vietnam: [
    [10, 11],
    [
      'sapa 2 hanoi 2 halong-bay 1',
      'hanoi 3 halong-bay 2 ho-chi-minh-city 3',
      'sapa 2 hanoi 2 halong-bay 1 ho-chi-minh-city 2 phu-quoc 3',
    ],
  ],
  // The high parks open fully only in summer, when the Utah desert is hottest; in winter it is
  // California's desert that is mild.
  'US national parks': [
    [6, 7, 8, 9],
    [
      'jackson 2 west-yellowstone 2',
      'jackson 3 west-yellowstone 3',
      'jackson 3 west-yellowstone 3 glacier 2',
      'estes-park 2 jackson 3 west-yellowstone 3 glacier 3',
    ],
    [12, 1, 2],
    [
      'joshua-tree 2 death-valley 2',
      'joshua-tree 2 death-valley 2 las-vegas 1',
      'joshua-tree 2 death-valley 2 springdale 2 bryce 1',
    ],
  ],
};
// What people type, and the region above it means.
const REGION_ALIAS = {
  'Southeast Asia': ['southeast asia', 'south east asia', 'se asia', 'indochina', 'asia'],
  'East Asia': ['east asia', 'far east', 'korea and japan', 'japan and korea'],
  'Central Asia': ['central asia', 'silk road', 'the stans'],
  'The Caucasus': ['caucasus', 'armenia and georgia', 'georgia and armenia'],
  'The Middle East': ['middle east'],
  Europe: ['europe', 'eurotrip', 'euro trip', 'western europe'],
  Scandinavia: ['scandinavia', 'nordics', 'nordic countries', 'scandi'],
  'The Baltics': ['baltics', 'baltic states', 'baltic'],
  'The Balkans': ['balkans', 'balkan', 'adriatic'],
  'Central Europe': ['central europe', 'eastern europe', 'east europe'],
  'Belgium and the Netherlands': ['benelux', 'low countries', 'belgium and holland'],
  'The Alps': ['alps', 'swiss alps'],
  'The Mediterranean': ['mediterranean', 'southern europe'],
  'Spain and Portugal': ['iberia', 'iberian peninsula'],
  Andalusia: ['andalusia', 'andalucia', 'southern spain', 'south of spain'],
  'Greek islands': ['greek islands', 'greek island hopping', 'cyclades', 'greece islands'],
  Scotland: ['scotland', 'scottish highlands', 'highlands'],
  Tuscany: ['tuscany'],
  Sicily: ['sicily'],
  Bavaria: ['bavaria', 'romantic road'],
  'Southern Africa': ['southern africa', 'africa'],
  'East Africa': ['east africa'],
  'South America': ['south america', 'latin america'],
  'Central America': ['central america'],
  'The Caribbean': ['caribbean'],
  Patagonia: ['patagonia'],
  Yucatán: ['yucatan', 'riviera maya', 'mayan ruins'],
  Rajasthan: ['rajasthan'],
  'Australia and New Zealand': ['oceania', 'new zealand and australia', 'australasia'],
  'US national parks': [
    'national parks',
    'national park',
    'us national parks',
    'usa national parks',
    'american national parks',
    'national parks usa',
    'national parks us',
  ],
  'American Southwest': [
    'american southwest',
    'southwest usa',
    'southwest',
    'utah',
    'arizona',
    'grand canyon',
  ],
  California: ['california', 'pacific coast highway', 'west coast', 'us west coast'],
  Hawaii: ['hawaii', 'hawaiian islands'],
  Florida: ['florida'],
  'New England': ['new england'],
  'Pacific Northwest': ['pacific northwest', 'pnw'],
  'Canadian Rockies': ['canadian rockies', 'rockies', 'western canada'],
  'Thailand and Vietnam': [],
};
// "Morocco 7 days in July" -> the line for that length and month, as [city, days] pairs.
const ROUTE_LINES = {};
const routeLen = (line) => (line.match(/\d+/g) || []).reduce((s, n) => s + Number(n) + 1, -1);
function routeLine(name, days, month) {
  const read = (lines) =>
      (ROUTE_LINES[lines[0]] ??= lines.map((t) => {
        const w = t.split(' '),
          stops = [];
        for (let i = 0; i < w.length; i += 2) stops.push([w[i], Number(w[i + 1])]);
        return { stops, n: stops.reduce((s, x) => s + x[1], stops.length - 1) };
      })),
    lists = [];
  const seasons = ROUTE_SEASONS[name] || [];
  for (let i = 0; i < seasons.length; i += 2)
    if (seasons[i].includes(month)) lists.push(read(seasons[i + 1]));
  if (ROUTES[name]) lists.push(read(ROUTES[name]));
  for (const l of lists) {
    const hit = l.find((x) => x.n === days);
    if (hit) return hit;
  }
  // A long weekend: the place the short trip stays longest.
  if (days < 5 && lists.length) {
    const s = lists.flat().find((x) => x.n === 5)?.stops;
    if (s) return { stops: [[s.reduce((a, b) => (b[1] > a[1] ? b : a))[0], days]], n: days };
  }
  const short = (lists.at(-1) || []).filter((x) => x.n < days);
  return short.length ? short.reduce((a, b) => (b.n > a.n ? b : a)) : null;
}

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const u = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}
function exportCSV() {
  let items;
  if (location.hash.startsWith('#/trip')) {
    items = S.trip.flatMap((id) => {
      const picks = S.saved.map((pid) => P[pid]).filter((p) => p.cityId === id);
      return picks.length ? picks : C[id].items.map((p) => P[p.id]);
    });
  } else items = S.saved.map((id) => P[id]);
  if (!items.length) {
    toast('Save some places or add destinations first.');
    return;
  }
  // Notes and source links come with each city's detail file.
  if (
    !withCities(
      items.map((p) => p.cityId),
      exportCSV,
    )
  )
    return;
  const csvcell = (x) => {
    let v = String(x ?? '');
    if (/^[=+@]/.test(v) || (/^\-/.test(v) && !/^\-\d+(\.\d+)?$/.test(v))) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  };
  const rows = [
    [
      'Name',
      'City',
      'Country',
      'Latitude',
      'Longitude',
      'Category',
      'Notes',
      'Google Maps',
      'Source',
    ],
    ...items.map((p) => [
      p.name,
      p.cityName,
      C[p.cityId].country,
      p.lat,
      p.lon,
      typesFor(p).join(' / '),
      [p.summary, (p.mustOrder || []).join(', '), p.tip, S.notes[p.id] || ''].join(' '),
      mapsPin(p),
      p.sourceUrls?.[0] || '',
    ]),
  ];
  download(
    'Tandem-Roads-Google-My-Maps-Pins.csv',
    '\uFEFF' + rows.map((r) => r.map(csvcell).join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  );
  toast(`${items.length} pins exported. Import the CSV in Google My Maps.`);
}
function importTrip() {
  $('#import-file').click();
}

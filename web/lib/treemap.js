// A "squarified" treemap layout: it splits a rectangle into boxes whose areas match the values,
// and keeps each box as close to a square as it can, so the labels fit.
//
// entries: a list of objects that each have a "value" (a number above 0).
// box: { x, y, width, height }.
// Returns a list of { entry, x, y, width, height }.

// How far a row of boxes is from square. A lower number is better.
// rowValues: the areas in the row. side: the length of the side the row lies along.
function worstRatio(rowValues, side) {
  let sum = 0;
  let largest = 0;
  let smallest = Infinity;
  for (const value of rowValues) {
    sum += value;
    largest = Math.max(largest, value);
    smallest = Math.min(smallest, value);
  }
  const sideSquared = side * side;
  const sumSquared = sum * sum;
  return Math.max((sideSquared * largest) / sumSquared, sumSquared / (sideSquared * smallest));
}

// The areas of the items in a row.
function areasOf(row) {
  const areas = [];
  for (const item of row) {
    areas.push(item.area);
  }
  return areas;
}

// Put one row of boxes along the shorter side of the free space. Returns the space that is left.
function placeRow(row, free, results) {
  let rowArea = 0;
  for (const item of row) {
    rowArea += item.area;
  }

  if (free.width >= free.height) {
    // A column on the left side of the free space.
    const columnWidth = rowArea / free.height;
    let y = free.y;
    for (const item of row) {
      const height = item.area / columnWidth;
      results.push({ entry: item.entry, x: free.x, y: y, width: columnWidth, height: height });
      y += height;
    }
    return { x: free.x + columnWidth, y: free.y, width: free.width - columnWidth, height: free.height };
  }

  // A row along the top of the free space.
  const rowHeight = rowArea / free.width;
  let x = free.x;
  for (const item of row) {
    const width = item.area / rowHeight;
    results.push({ entry: item.entry, x: x, y: free.y, width: width, height: rowHeight });
    x += width;
  }
  return { x: free.x, y: free.y + rowHeight, width: free.width, height: free.height - rowHeight };
}

export function squarify(entries, box) {
  // Keep entries with a value above 0, biggest first.
  const sorted = [];
  for (const entry of entries) {
    if (entry.value > 0) {
      sorted.push(entry);
    }
  }
  sorted.sort((a, b) => b.value - a.value);

  // Scale the values so they fill the box exactly.
  let total = 0;
  for (const entry of sorted) {
    total += entry.value;
  }
  if (total === 0) {
    return [];
  }

  const scale = (box.width * box.height) / total;
  const items = [];
  for (const entry of sorted) {
    items.push({ entry: entry, area: entry.value * scale });
  }

  const results = [];
  let free = { ...box };
  let row = [];

  for (const item of items) {
    const side = Math.min(free.width, free.height);
    const rowWithItem = row.concat([item]);

    // Add the item to the row if that makes the row more square. If not, place the row first.
    let addToRow = row.length === 0;
    if (!addToRow) {
      addToRow = worstRatio(areasOf(rowWithItem), side) <= worstRatio(areasOf(row), side);
    }
    if (addToRow) {
      row = rowWithItem;
    } else {
      free = placeRow(row, free, results);
      row = [item];
    }
  }
  if (row.length > 0) {
    placeRow(row, free, results);
  }
  return results;
}

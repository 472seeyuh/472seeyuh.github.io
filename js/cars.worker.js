// Builds the cars off the main thread, so the page never stutters while the next
// one is prepared.
// Loaded with this file's own ?v=, since a worker doesn't use the page's
// import map (tools/stamp.py).
const loading = import(`./cars.js${self.location.search}`);

onmessage = async ({ data: { id, car, N } }) => {
  const cars = await loading;
  const homes = cars[car](N), faces = homes.faces;
  postMessage({ id, homes, faces }, [homes.buffer, faces.buffer]);
};

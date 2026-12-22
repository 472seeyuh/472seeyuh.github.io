// Builds the cars off the main thread, so the page never stutters while the next
// one is prepared.
import * as cars from './cars.js';

onmessage = ({ data: { id, car, N } }) => {
  const homes = cars[car](N), faces = homes.faces;
  postMessage({ id, homes, faces }, [homes.buffer, faces.buffer]);
};

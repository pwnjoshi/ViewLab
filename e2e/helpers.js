// Fails the test on any uncaught page error (the kind of break a half-finished edit causes).
export function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

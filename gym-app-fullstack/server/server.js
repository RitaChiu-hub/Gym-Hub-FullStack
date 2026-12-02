const app  = require("./app");
const PORT = process.env.PORT || 3000;

app.listen(PORT, (err) => {
  // Express 5 passes startup errors (e.g. the port is already in use) to this callback
  if (err) {
    console.error(`Could not start the server: ${err.message}`);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${PORT}`);
});
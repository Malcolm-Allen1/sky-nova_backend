const app = require("./app");

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Skynova API running on port ${port}`));
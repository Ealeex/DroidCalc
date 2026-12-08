const express = require('express');
const path = require('node:path');

const app = express();
const port = Number(process.env.PORT || 3001);
app.use(express.static(path.join(__dirname, 'public')));
app.listen(port, '0.0.0.0', () => {
  console.log('DroidCalc is listening on all IPv4 interfaces on port ' + port);
});

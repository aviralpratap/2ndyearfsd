
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();


app.use((req, res, next) => {
    console.log(req.method, req.url);
    next();
});


function serveHTML(fileName) {
    return (req, res) => {
        const filePath = path.join(__dirname, 'public', fileName);

        fs.readFile(filePath, 'utf8', (err, data) => {
            if (err) {
                return res.status(500).send('Error loading HTML file');
            }
            res.send(data);
        });
    };
}

app.get('/', serveHTML('index.html'));
app.get('/about', serveHTML('about.html'));
app.get('/contact', serveHTML('contact.html'));

app.listen(3000, () => {
    console.log('Server running on port 3000');
});

const {rateLimit}  = require("express-rate-limit");


// user login  
const LoginRate = rateLimit({
    windowMs : 15 * 60 * 1000,
    limit : 5,
    message : {
        success : false,
        message : "Too many Request. Please try again later"
    },
    standardHeaders:true,
    legacyHeaders : false,
});

// register 
const RegisterRate = rateLimit({
    windowMs :  24 * 60 * 60 * 1000,
    limit: 5,
    message :{
        success : false,
        message : "Too many Request. Please try again later"
    },
    standardHeaders : true,
    legacyHeaders : false,
});

// all articles 
const ArticlesRate = rateLimit({
    windowMs : 15 * 60 * 1000,
    limit: 100,
    message : {
        success : false,
        message : "Too many Request. Please try again later"
    },
    standardHeaders : true,
    legacyHeaders : false,
});


module.exports = {LoginRate,RegisterRate,ArticlesRate};
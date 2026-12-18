// refresh token 

const jwt = require("jsonwebtoken");

const RefreshAuth = (req,res,next)=>{
    const refreshToken = req.cookies.refreshToken;
    if(!refreshToken){
        return res.status(401).send("Login Required!");
    }

    try {
        const decode = jwt.verify(refreshToken , process.env.REFRESH_SECRET_KEY);
        req.user = decode;
        next();
    } catch (error) {
        return res.status(401).send("invalid Request! Login Required");
    }
}

module.exports = RefreshAuth;
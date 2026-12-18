const express = require("express");
const router = express.Router();
const Users = require("../models/users");
const Joi = require("joi");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const {UniqueConstraintError} = require("sequelize");
const Auth = require("../middleware/auth");
const {LoginRate, RegisterRate} = require("../middleware/rateLimit");
const RefreshAuth = require("../middleware/refreshAuth");

// file upload config
const storage = multer.diskStorage({
    destination : (req,file,cb) => {cb(null , "public/usersPic")},
    filename : (req,file,cb)=>{cb(null , new Date().toDateString()+ `N${Math.ceil(Math.random()*1000)}` + file.originalname )}
})
const upload = multer({
    storage : storage
});


// get user with mobile and password
router.post("/login",LoginRate,async (req , res)=>{
    const {mobile , password} = req.body;
    const user  = await Users.findOne({
        where : {mobile : mobile}
    });
    if(!user)
    {
        res.status(401).send("Mobile or Password is incorrect!");
        return;
    }
    const isPassword = await bcrypt.compare(password , user.password);
    if(!isPassword)
    {
        res.status(401).send("Mobile or Password is incorrect!");
        return;
    }
    try {
        const token = jwt.sign({name: user.name , mobile : user.mobile},process.env.SECRET_KEY,{expiresIn:24*60*60*1000});
        const refreshToken = jwt.sign({neme: user.name , mobile: user.mobile},process.env.REFRESH_SECRET_KEY,{expiresIn:30*24*60*60*1000});
        res.cookie("accessToken",token,{
            httpOnly : true,
            secure : false,
            sameSite :"lax",
            maxAge : 24*60*60*1000,
            path:"/"
        });
        res.cookie("refreshToken",refreshToken,{
            httpOnly : true,
            secure : false,
            sameSite :"lax",
            maxAge : 30*24*60*60*1000,
            path:"/"
        });
        user.refreshToken = await bcrypt.hash(refreshToken,10);
        await user.save();
        res.status(200).send("login was successful");
    } catch (error) {
        let errorMessage = error.message;
        if(error.errors)
        {
            error.errors.map(item => {
                errorMessage = errorMessage + `\n ${item.message}`
            });
        };
        res.status(500).send(errorMessage);
    }
});

//get one user (login using jwt) 
router.get("/me",Auth,async(req,res)=>{
    const user = await Users.findOne({
        where : {mobile : req.user.mobile},
        attributes : {
            exclude : ["password"]
        },
    });
    if(!user)
    {
        res.status(404).send("Somthing Went wrong");
        return;
    }
    res.status(200).send(user);
});

//refresh user Token
router.get("/me/refresh",RefreshAuth,async(req,res)=>{
    const user = await Users.findOne({
        where : {mobile : req.user.mobile},
        attributes : {
            exclude : ["password"]
        }
    });
    if(!user){
        return res.status(401).send("Login required!");
    }
    try {
        const token = jwt.sign({name: user.name , mobile : user.mobile},process.env.SECRET_KEY,{expiresIn:10*60*1000});
        const refreshToken = jwt.sign({neme: user.name , mobile: user.mobile},process.env.REFRESH_SECRET_KEY,{expiresIn:10*24*60*60*1000});
        res.cookie("accessToken",token,{
            httpOnly : true,
            secure : false,
            sameSite :"lax",
            maxAge : 10*60*1000,
            path:"/"
        });
        res.cookie("refreshTocken",refreshToken,{
            httpOnly : true,
            secure : false,
            sameSite :"lax",
            maxAge : 10*24*60*60*1000,
            path:"/"
        });
        user.refreshToken = await bcrypt.hash(refreshToken,10);
        await user.save();
        res.status(200).send("refresh was successful");
    } catch (error) {
        return res.status(401).send("Somthing went wrrong! login required");
    }
})

// logout 

router.post("/me/logout",RefreshAuth, async (req,res)=>{
    const user = await Users.findOne({
        where : {mobile : req.user.mobile}
    });
    if(!user)
    {
        res.status(401).status("somthing went wrrong");
    }
    try {
        res.clearCookie("accessToken",{
            httpOnly : true,
            secure : false,
            sameSite : "lax",
            path:"/"
        });
        res.clearCookie("refreshToken",{
            httpOnly : true,
            secure : false,
            sameSite : "lax",
            path:"/"
        });
        user.refreshToken = null
        await user.save();
        res.status(200).send("Logout Successful");
    } catch (error) {
        let errorMessage = error.message;
        if(error.errors)
        {
            error.errors.map(item => {
                errorMessage = errorMessage + `\n ${item.message}`
            });
        };
        res.status(500).send(errorMessage);
    }
});


// create user
router.post("/signIn", RegisterRate ,async (req , res)=>{
    const {name , mobile , password} = req.body;
    const role = "user";
    const schema = Joi.object({
        name : Joi.string().min(3).required(),
        mobile : Joi.string().min(10).required(),
        password : Joi.string().min(6).required(),
    });
    const {error} = schema.validate({
        name : name,
        mobile : mobile,
        password : password,
    });
    if(error){
        res.status(401).send(error.message);
        return;
    }
    // hashedPassword
    const hashedPassword = await bcrypt.hash(password,10);
    try {
        await Users.create({
            name : name,
            mobile : mobile,
            password : hashedPassword,
            image : null,   // if no image given set defaultImage 
            role : role
        });
        res.status(201).send("your Account Created !");
    } catch (error) {
        let errorMessage = error.message;
        if(error instanceof UniqueConstraintError)
        {
            res.status(409).send("This mobile number already exist!")
            return;
        }
        if(error.errors){
            error.errors.map(item => {
                errorMessage = errorMessage + `\n ${item.message}`
            })
        }
        res.status(500).send(errorMessage);
    }
});

//updata user
router.put("/me/profile",Auth, upload.single("image"),async (req,res)=>{
    const {firstname, lastname, email, social_1, social_2, social_3} = req.body;
    const file = req.file;
    const user = await Users.findOne({
        where : {mobile : req.user.mobile}
    });
    if(!user)
    {
        res.status(404).send("user not found");
        return;
    }
    const schema = Joi.object({
        firstname : Joi.string().regex(/^[a-zA-Z]+$/),
        lastname : Joi.string().regex(/^[a-zA-Z]+$/),
        email : Joi.string().email(),
        social_1 : social_1 ? Joi.string() : Joi.any(),
        social_2 : social_2 ? Joi.string() : Joi.any(),
        social_3 : social_3 ? Joi.string() : Joi.any(),
        image : file?.filename ? Joi.string() : Joi.any(),
    });
    const {error} = schema.validate({
        firstname : firstname,
        lastname : lastname,
        email : email,
        image : file?.filename,
        social_1 : social_1,
        social_2 : social_2,
        social_3 : social_3,
    });
    if(error)
    {
        const filePath = path.join(process.cwd(),"public/usersPic",(req.file?.filename ? req.file?.filename : "")); // filePath cannot be undefind
        fs.unlink(filePath,(error)=>{
            if(error){
                console.log(error.message)
            }
        })
        res.status(401).send("validation error");
        return;
    }
    try {
        const filePath = path.join(process.cwd(),"public/usersPic",(user.image ? user.image : "")); // filePath cannot be undefind
        fs.unlink(filePath,(error)=>{
            if(error){
                console.log(error.message)
            }
        });
        await user.update({
            firstname : firstname,
            lastname : lastname,
            email : email,
            social_1 : social_1,
            social_2 : social_2,
            social_3 : social_3,
            image : file?.filename
        });
        res.status(201).send("Profile updated")
    } catch (error) {
        let errorMessage = error.message;
        if(error instanceof UniqueConstraintError)
        {
            res.status(409).send(error.message)
            return;
        }
        if(error.errors){
            error.errors.map(item => {
                errorMessage = errorMessage + `\n ${item.message}`
            })
        }
        res.status(500).send(errorMessage);
    }
})




module.exports = router;
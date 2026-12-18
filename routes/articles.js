// articles route

const express = require("express");
const router = require("express").Router();
const Articles = require("../models/articles");
const Users = require("../models/users");
const {Op} = require("sequelize");
const Joi = require("joi");
const multer = require("multer");
const Auth = require("../middleware/auth");
const fs = require("fs");
const path = require("path");
const {UniqueConstraintError, where} = require("sequelize");
const SanitizeContent = require("../utilities/sanitizeHtml");


// upload image config
const storage = multer.diskStorage({
    destination : (req,file,cb) => {cb(null , "public/usersArticlePic")},
    filename : (req,file,cb)=>{cb(null , new Date().toDateString()+ `N${Math.ceil(Math.random()*10000)}` + file.originalname)}
})
const upload = multer({
    storage : storage
});


//get one Article


//get all articles (public ones) with pagination
router.get("/",async(req,res)=>{
    const {page,qty,cat,title} = req.query;
    const objectQuery = {state:"published"};
    const currentPage = page ? page : 1;
    const limit = qty ? qty : 6;
    if(cat.length) // cat is an array
    {
        objectQuery.category = {
            [Op.in]:cat
        }
    }
    if(title)
    {
        objectQuery.title = {
            [Op.like] : `%${title}%`
        }
    }
    
    try {
        const articles = await Articles.findAll({
            where:objectQuery,
            attributes:{
                exclude : ["state","content","updatedAt","userId"]
            },
            limit : limit,
            offset : limit * (currentPage-1)
        });
        const articlesCount = await Articles.findAll({
            where:{state : "published"}
        });
        const lastPage = Math.ceil(articlesCount/limit);
        res.status(200).send({alrticles:articles,currentPage:currentPage,lastPage:lastPage})
    } catch (error) {
        res.status(501).send("something went wrong")
    }
})


//get all user articles (with pagination)
router.get("/me/myArticles",Auth,async(req,res)=>{
    const user  = await Users.findOne({
        where : {mobile : req.user.mobile},
        attributes : {
            exclude : ["password"]
        }
    });
    if(!user)
    {
        res.status(404).send("User not Found");
        return;
    }
    const userId = user.id;
    const {page,qty} = req.query;
    const currentPage = page ? page : 1;
    const limit =  qty ? qty : 4 ;
    try {
        const articles = await Articles.findAll({
            where : {userId:userId},
            attributes : {
                exclude : ["content","userId"]
            },
            limit : limit,
            offset : limit * (currentPage-1)
        });
        const TotalArticles = await Articles.count({
            where : {userId : userId}
        });
        const lastPage = Math.ceil(TotalArticles/limit);
        res.status(200).send({articles:articles,lastPage:lastPage,currentPage:currentPage});
    } catch (error) {
        res.status(500).send("somthing went wrong");
    }
})



//get user TotalArticle, Published, Draft, last 4 articles
router.get("/me/dashboard",Auth,async(req,res)=>{
    const user = await Users.findOne({
        where : {mobile : req.user.mobile},
        attributes : {
            exclude : ["password"]
        }
    });
    if(!user)
    {
        res.status(401).send("User not Found")
        return;
    }
    const userId = user.id;
    const userName = user.name;
    try {
        const TotalArticles = await Articles.count({
            where : {userId : userId},
        });
        const PublishedArticles = await Articles.count({
            where : {userId:userId,state:"published"}
        });
        const DraftedArticles = await Articles.count({
            where : {userId:userId,state:"draft"}
        });
        const AllArticles = await Articles.findAll({
            where : {userId:userId},
            attributes : {
                exclude : ["content","category","createdAt","updatedAt","userId"]
            },
        });
        const RecentArticles = AllArticles.slice(-4).reverse();
        res.status(200).send({userName:userName,total:TotalArticles,published:PublishedArticles,drafted:DraftedArticles,recent:RecentArticles});
    } catch (error) {
        res.status(500).send("Somthing Went Wrong");
    }
})

//create user article
router.post("/me/article/create",Auth,upload.single("image"),async(req,res)=>{
    const user = await Users.findOne({
        where : {mobile : req.user.mobile},
        attributes : {
            exclude : ["password"]
        }
    });
    if(!user){
        res.status(401).send("Somthing Went Wrong");
        return;
    }
    const userId = user.id;
    const file = req.file;
    const {state , title , content , category , description} = req.body;
    // cleaning content
    const cleanContent = SanitizeContent(content);
    const schema = Joi.object({
        state : Joi.string().required(),
        title : Joi.string().min(3).required(),
        description : Joi.string().min(10).required(),
        content : Joi.string().min(20).required(),
        category : Joi.string().required(),
        image : file?.filename ? Joi.string() : Joi.any(),
    });
    const {error} = schema.validate({
        state : state,
        title : title,
        description : description,
        content : cleanContent,
        category : category,
        image : file?.filename ? file.filename : null,
    });
    if(error)
    {
        const filePath = path.join(process.cwd(),"public/usersArticlePic",(req.file?.filename ? req.file?.filename : "")); // filePath cannot be undefind
        fs.unlink(filePath,(error)=>{
            if(error){
                console.log(error.message)
            }
        })
        res.status(403).send(error.message);
        return;
    };
    try {
        await Articles.create({
            state : state,
            title : title ,
            description : description,
            content : cleanContent,
            category : category,
            image : file?.filename ? file.filename : null,
            userId : userId
        })
        res.status(201).send("Article Successfuly Created")
    } catch (error) {
        let errorMessage = error.message;
        if(error.errors)
        {
            error.errors.map(item => {
                errorMessage = errorMessage + `\n ${item.message}`
            })
        }
        res.status(401).send(errorMessage);
    }

})

//update user article


//delete user article


module.exports = router;
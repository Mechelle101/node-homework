// Nodes builtin crypto tools
const crypto = require("crypto");
const util = require("util");
const scrypt = util.promisify(crypto.scrypt);
const { userSchema } = require("../validation/userSchema");
const prisma = require("../db/prisma");
const { StatusCodes } = require("http-status-codes");
// JWT helpers
const { randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");

// Password helpers
// creates random salt, hashes the password, returns "salt:hash"
async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const derivedKey = await scrypt(password, salt, 64);
    return `${salt}:${derivedKey.toString("hex")}`;
}

// splits the stored "salt:hash", re-hashes the attempt with the same salt
async function comparePassword(inputPassword, storedHash) {
    const [salt, key] = storedHash.split(":");
    const keyBuffer = Buffer.from(key, "hex");
    const derivedKey = await scrypt(inputPassword, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
}

const cookieFlags = (req) => {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production", //when HTTPS available
        sameSite: "Strict",
    };
};

const setJwtCookie = (req, res, user) => {
    // sign JWT, every logon gets a new UUID.
    const payload = { id: user.id, csrfToken: randomUUID() };
    //builds header, how the token is signed, adding timestamps to payload
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });
    // set cookie. the production vs testing flags need to be different
    res.cookie("jwt", token, { ...cookieFlags(req), maxAge: 3600000 }); //expire 1h
    // needed in the body returned by logon() and register()
    return payload.csrfToken;
};

// register route handler (req: what the client sent, res: my reply)
// the function needs to be async to be able to use await, needed for PW hashing
const register = async (req, res, next) => {
    // first validate, if theres not a request body...
    if(!req.body) req.body = {};

    // reCAPTCHA block
    let isPerson = false;
  if (req.body.recaptchaToken) {
    const token = req.body.recaptchaToken;
    const params = new URLSearchParams();
    // building the string
    params.append("secret", process.env.RECAPTCHA_SECRET);
    params.append("response", token);
    params.append("remoteip", req.ip);
    const response = await fetch(
      // might throw an error that would cause a 500 from the error handler
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        // producing the string
        body: params.toString(),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      },
    );
    const data = await response.json();
    if (data.success) isPerson = true;
    //removes the token once it is used, important for housekeeping
    delete req.body.recaptchaToken;
  } else if (
    // testing path
    process.env.RECAPTCHA_BYPASS &&
    // reading a request header
    req.get("X-Recaptcha-Test") === process.env.RECAPTCHA_BYPASS
  ) {
    // might be a test environment
    isPerson = true;
  }
  if (!isPerson) {
    return res
      .status(StatusCodes.BAD_REQUEST)
      .json({ message: "Bot verification failed. Please complete the reCAPTCHA." });
  }
    const { error, value } = userSchema.validate(req.body, { abortEarly: false });

    if(error) return res.status(400).json({message: error.message});

    // destructuring the following... adding value.email, value.name, value.password. 
    const { name, email, password } = value;

    // hash the PW before storing anything
    const hashedPassword = await hashPassword(password);

    // save the user to the users table
    try {
        const result = await prisma.$transaction(async (tx) => {
            // create the user account
            const newUser = await tx.user.create({
                data: { name, email, hashedPassword },
                select: { id: true, email: true, name: true, createdAt: true },
            });

            // welcome tasks
            const welcomeTaskData = [
                { title: "Complete your profile", userId: newUser.id, priority: "medium" },
                { title: "Add your first task", userId: newUser.id, priority: "high" },
                { title: "Explore the app", userId: newUser.id, priority: "low" },
            ];
            // batch insert for all three
            await tx.task.createMany({ data: welcomeTaskData });

            // fetch the created tasks to send back
            const welcomeTasks = await tx.task.findMany({
                where: {
                    userId: newUser.id,
                    title: { in: welcomeTaskData.map((t) => t.title) },
                },
                select: { id: true, title: true, isCompleted: true, userId: true, priority: true },
            });

            // once the transaction commits you get the result
            return { user: newUser, welcomeTasks }
        });

        // the jwt cookie now marks the user as logged in
        const csrfToken = setJwtCookie(req, res, result.user);

        res.status(201).json({
            name: result.user.name,
            email: result.user.email,
            // front end sends this back in X-CSRF-TOKEN header
            csrfToken,
            user: result.user,
            welcomeTasks: result.welcomeTasks,
            transactionStatus: "success",
        });
        return;
    } catch (err) {
        // P2002 = Prisma code for UNIQUE rule was broken
        if (err.name === "PrismaClientKnownRequestError" && err.code === "P2002") {
            return res.status(400).json({ message: "That email is already registered." });
        }
        // any other database error goes to the global error handler
        return next(err);
    }
};

// Logon - added async to be able to use await
const logon = async (req, res) => {
    // make sure there is always a request body to read from
    if(!req.body) req.body = {};
    // gets the values the user typed to login
    let { email, password } = req.body;

    // auth failed if no email or PW found
    if(typeof email !== "string" || !password) {
        return res.status(401).json({ message: "Authentication failed." });
    }

    // convert to lowercase
    email = email.toLowerCase();

    // find the user in the DB
    const foundUser = await prisma.user.findUnique({ where: { email } });
    
    // only compares if a user was found and a PW was sent
    const goodCredentials = 
        foundUser && password && (await comparePassword(password, foundUser.hashedPassword));

    // no match: 401/unauthorized and return to stop running
    if(!goodCredentials) {
        return res.status(401).json({ message: "Authentication failed." });
    }

    // set the jwt cookie
    const csrfToken = setJwtCookie(req, res, foundUser);
    // the status is a 200/ok because it does not create anything new
    res.status(200).json({ 
        name: foundUser.name, 
        email: foundUser.email, 
        csrfToken 
    });
};

// Logoff
const logoff = (req, res) => {
    // clear the cookie using the same flags it was set with
    res.clearCookie("jwt", cookieFlags(req));
    res.status(200).json({ message: "Logged off." });
};

// show one user, up to 5 of their incomplete tasks (eager loading)
const show = async (req, res) => {
    // route params arrive as strings so convert to a number
    const userId = parseInt(req.params?.id);

    // valid number check - 400
    if(isNaN(userId)) {
        return res.status(400).json({ message: "Invalid user ID." });
    }

    // auth - user can only view their own record: 403
    if (userId !== req.user.id) {
        // 403 could indicate the user exists, should use a 404 not found instead! 
        return res.status(403).json({ message: "Forbidden." });
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            // hashedPassword not included
            Task: {
                where: { isCompleted: false },   // only incomplete tasks
                select: { id: true, title: true, priority: true, createdAt: true },
                orderBy: { createdAt: "desc" },  // newest first
                take: 5,                         // at most 5
            },
        },
    });

    // user was deleted while still logged in: 404
    if (!user) {
        return res.status(404).json({ message: "User not found." });
    }

    res.status(200).json(user);
};

module.exports = { register, logon, logoff, show };

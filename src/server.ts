import "dotenv/config";
import app from "./app";

const port = Number(process.env.PORT) || 5000;

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

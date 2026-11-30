import { env } from "./utils/env";
import { createServer } from "./app";

const server = createServer();

server.listen(env.PORT, () => {
    console.log(`Server is running at http://localhost:${env.PORT}`);
    console.log(`CORS origins: ${env.clientOrigins.join(", ")}`);
})

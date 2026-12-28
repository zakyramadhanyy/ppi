import { startReading } from "./reading";
import { startMenu } from "./menu";

startMenu();
startReading();
if (document.documentElement.classList.contains("live")) void import("./motion").then(({ move }) => move());

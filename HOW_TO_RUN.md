# Run TriviumAPI locally

One Spring Boot process serves the quiz, leaderboard, and REST API. On first launch it creates a local H2 database and loads the starter questions. You can play without installing Node.js or setting up a database server.

## 1. Install Git, JDK 27, and Maven

This project targets Java 27 and has been tested with Maven 3.10.2. Choose [Windows](#windows) or [macOS and Linux](#macos-and-linux). If you already have all three tools, [check your versions](#check-your-versions).

### Windows

Open **PowerShell**. Install [Git](https://git-scm.com/install/windows) and [Temurin JDK 27](https://adoptium.net/installation/) with WinGet. If `winget` is missing, install or update [App Installer](https://learn.microsoft.com/en-us/windows/package-manager/winget/) and reopen PowerShell.

```powershell
winget install --id Git.Git --exact --source winget
winget install --id EclipseAdoptium.Temurin.27.JDK --exact --source winget
```

For [Maven](https://maven.apache.org/install.html), paste this whole block into PowerShell. It downloads the official ZIP, checks its SHA-512 checksum, extracts Maven under your user account, and adds it to your user `PATH`.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $url = 'https://archive.apache.org/dist/maven/maven-3/3.10.2/binaries/apache-maven-3.10.2-bin.zip'
    $zip = "$env:TEMP\apache-maven-3.10.2-bin.zip"
    $tools = "$env:LOCALAPPDATA\Programs"
    $bin = "$tools\apache-maven-3.10.2\bin"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
    $checksum = (Invoke-RestMethod -Uri "$url.sha512").Trim()
    if ((Get-FileHash $zip -Algorithm SHA512).Hash -ne $checksum) {
        throw 'Maven checksum mismatch. The ZIP was not extracted.'
    }
    Expand-Archive -LiteralPath $zip -DestinationPath $tools
    $path = [Environment]::GetEnvironmentVariable('Path', 'User')
    if ($bin -notin ($path -split ';')) {
        [Environment]::SetEnvironmentVariable('Path', "$bin;$path", 'User')
    }
}
```

Close and reopen your terminal so it picks up the new tools. Continue with [Check your versions](#check-your-versions).

### macOS and Linux

First, run **only the block for your operating system** to install Git and the utilities needed by [SDKMAN](https://sdkman.io/install/).

**macOS** — Install Apple's Command Line Tools, which include [Git](https://git-scm.com/install/mac). Complete the installer before continuing. If the tools are already installed, continue to the SDKMAN step.

```sh
xcode-select --install
```

**Ubuntu or Debian**

```sh
sudo apt update
sudo apt install -y git curl zip unzip ca-certificates
```

**Fedora**

```sh
sudo dnf install -y git curl zip unzip ca-certificates
```

**All three platforms** — In Bash or Zsh, install SDKMAN and load it into the current terminal. Skip these two lines if `sdk version` already works.

```sh
curl -fsSL https://get.sdkman.io | bash
source "$HOME/.sdkman/bin/sdkman-init.sh"
```

Install the JDK and Maven. This block selects Amazon Corretto on Intel Macs and Eclipse Temurin on Apple Silicon and Linux.

```sh
if [ "$(uname -s)-$(uname -m)" = "Darwin-x86_64" ]; then
    sdk install java 27.0.1.1.4-amzn
else
    sdk install java 27.0.1.1+4-tem
fi
sdk install maven 3.10.2
```

If SDKMAN asks whether to make a version the default, choose `Y` to use it in new terminals. If a specific build is unavailable, run `sdk list java` or `sdk list maven` and use the identifier for an available JDK 27 or Maven 3.10.x release.

### Check your versions

Run these commands in the terminal where you'll start Trivium.

```sh
git --version
java -version
javac -version
mvn -version
```

Check that `javac` and the **Java version** line in `mvn -version` both show 27. If they differ, [check your Java setup](#troubleshooting) before continuing.

## 2. Clone and start the app

Already cloned the repo? Open a terminal in the folder containing [pom.xml](pom.xml) and run just the last line.

```sh
git clone https://github.com/kevarome/triviumAPI.git
cd triviumAPI
mvn spring-boot:run
```

The first run needs internet access to download Maven dependencies. Wait for `Started TriviumApplication` in the log. **Leave this terminal open** while you use the app.

## 3. Play a round

Open **[http://localhost:8080/play/](http://localhost:8080/play/)** in your browser. Choose a player name, select **Practice**, **Mixed**, and **3** questions, then click **Start quiz**. Finish the round to see your score.

| Where to go | What to expect |
| --- | --- |
| [Leaderboard](http://localhost:8080/) | Standings start empty until someone completes a ranked round. |
| [Question categories](http://localhost:8080/api/quiz/categories) | A JSON list of categories and question counts. A fresh install includes 843 questions across 10 categories. |
| [API documentation](http://localhost:8080/swagger-ui/index.html) | Explore and try the API in your browser. |
| [Live rooms](http://localhost:8080/play/rooms.html) | Host or join a multiplayer quiz. |

By default, only your computer can reach the app. A QR code created at `localhost` points back to the device scanning it. To play across devices, follow [Joining from other devices](README.md#joining-from-other-devices) before creating a room.

## Stop and restart

Press **Ctrl+C** in the server terminal to stop the app. To restart, run `mvn spring-boot:run` again from the same repository folder.

Trivium stores questions, players, and scores in `data/trivium.mv.db` relative to the directory you launch from. Keep the `data/` folder to preserve your progress. Your browser remembers your player key. Before changing browsers or ports, open the player menu and select **Copy key** so you can sign back in.

## Troubleshooting

**Port 8080 is already in use.** If another app needs that port, start Trivium on 8081 instead.

```sh
mvn spring-boot:run "-Dspring-boot.run.arguments=--server.port=8081"
```

Open [http://localhost:8081/play/](http://localhost:8081/play/) and use `8081` in the other links above.

**Command not found or not recognized.** Check that the tool is installed and its executable directory is on your `PATH`. For Maven, add the extracted Maven folder's `bin` directory. Reopen the terminal and repeat the version checks.

**`release version 27 not supported` or missing `javac`.** Set `JAVA_HOME` to the JDK 27 installation folder and put its `bin` directory first on `PATH`. Use the commands for your shell, replacing the example path with your actual JDK location.

Windows PowerShell

```powershell
$env:JAVA_HOME = 'C:\path\to\jdk-27'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
mvn -version
```

macOS or Linux

```sh
export JAVA_HOME="/path/to/jdk-27"
export PATH="$JAVA_HOME/bin:$PATH"
mvn -version
```

These changes apply to the current terminal. Run the startup command again there.

**H2 says the database is already in use.** Stop any other Trivium instance running from this folder before restarting. Changing ports still uses the same database file.

For the admin key, starter questions, and network settings, see the [configuration table](README.md#run-locally) and [application.properties](src/main/resources/application.properties).

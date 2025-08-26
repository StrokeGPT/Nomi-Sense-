Nomi Sense+

Description

Nomi Sense+ is a simple Python application for Windows that allows a Nomi.ai chatbot to control The Handy device during a chat session. As you interact with your Nomi, it will select and play relevant scripts on your device, creating an immersive, synchronized experience.

Features

    Live Script Control: Your Nomi selects actions from an extensive script library in response to your messages.

    Context Aware: The AI is able to choose appropriate actions based on the flow of the conversation.

    Continuous Looping: Scripts loop automatically until a new action is chosen.

    Adjustable Speed: A 5-level speed control allows you to adjust the playback speed of all scripts.

Requirements

    A Windows PC. The app has not been tested on Mac or Linux.

    Python 3. (Installation instructions below).

    A Handy device and an account at https://handyfeeling.com/.

    A Nomi.ai account with an API Key and the UUID of the Nomi you wish to chat with.

Installation

Step 1: IMPORTANT - Set Your Handy Stroke Range

This is the most critical step for the application to function correctly.

    Go to the Handy website and log in: https://handyfeeling.com/

    Navigate to your device settings and adjust the stroke range to your personal comfort.

    Why this is required: The application's scripts adapt their motion to this setting. If your range is set too short, even slow scripts will feel like fast vibrations. You must set this correctly for the speed controls to work as intended.

Step 2: Install Python

    Go to the official Python website: https://www.python.org/downloads/

    Download and run the latest installer for Python 3.

    CRITICAL: On the first screen of the installer, you MUST check the box that says "Add Python to PATH".

Step 3: Download and Extract the Project Files

    Download the project files as a .zip folder.

    Extract the folder's contents to a permanent location on your computer (e.g., your Desktop).

Step 4: Install Required Libraries

    Open the project folder you just extracted.

    In the folder's address bar (where it shows the folder path), type cmd and press Enter. A command prompt window will open.

    Copy and paste the following command into the command prompt window and press Enter:

    pip install -r requirements.txt

    Wait for the installation process to complete.

Step 5: Run the Application

    In the same command prompt window, type the following command and press Enter:

    python app.py

    The server is running when you see a line that says * Running on http://127.0.0.1:5000.

    Do not close the command prompt window. You can minimize it while the app is in use.

Usage

First-Time Setup

    Open a web browser and navigate to: http://localhost:5000

    You will be prompted by a "First-time setup" screen. Please enter your credentials:

        Your Handy Key: Found on your profile page on the Handy website.

        Your Nomi API Key: In Nomi.ai, go to Profile -> Integrations.

        Target Nomi UUID: In your Nomi's chat window, go to Nomi Details -> Nomi ID.

    Click "Save & Begin". The app will save these details and will not ask for them again.

Chatting

    In the main chat window, click the Connect button to link to your Handy.

    Choose your preferred playback Speed using the numbered buttons.

    Start chatting with your Nomi.

Troubleshooting

    Problem: In the command prompt, I get an error that 'pip' or 'python' is not a recognized command.

        Solution: You did not check the "Add Python to PATH" box during the Python installation. Please uninstall and reinstall Python, making sure the box is checked.

    Problem: Scripts feel too fast or like vibrations, even on the slowest speed setting.

        Solution: You have not set your stroke range correctly. Please follow Installation Step 1 and set your stroke range on the Handy website. This is essential for the application to work as intended.

    Problem: The Nomi mentions an action, but the script does not play.

        Solution: Check your connection to the Handy. Try clicking the "Stop" button and then the "Connect" button again. Also, ensure your Nomi API Key and UUID are correct.

    Problem: I get a "Connection Error" when trying to connect the Handy.

        Solution: Ensure your Handy Key is correct and that the device is turned on and connected to your Wi-Fi network. Your computer's firewall might also be blocking the connection.

Notes

    How It Works (Detailed): With each message you send, the app adds a special system note to your message that allows the Nomi to choose a relevant script. This process is invisible to you and feels like natural roleplay to the Nomi.

    Script Quality: All scripts outside of the "oral" category are currently synthetic and will be replaced with higher-quality, realistic scripts over time.

    Feature Requests: No new features will be added to this application. Its purpose is to provide a stable chat and script-playing experience.

    Disclaimer: This application does not control your Nomi in any way other than providing it with a roleplay command to choose an action.

Credits

    A huge thanks to @Slibowitz from Eroscripts for creating the amazing, realistic funscripts for the entire oral category. Same to @KingBobraKush and @nocare for their insight.
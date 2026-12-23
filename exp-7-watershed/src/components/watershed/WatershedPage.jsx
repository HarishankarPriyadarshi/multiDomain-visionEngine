import "../../App.css";
import Box from "@mui/material/Box";
import Tabs from "@mui/material/Tabs";
import { Menu as MenuIcon } from "@mui/icons-material";
import {
  Slider,
  MenuItem,
  Drawer,
  IconButton,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import Tab from "@mui/material/Tab";
import Button from "../styledbutton";
import Select from "../styledselect";
import { useState, useRef, useEffect, useContext } from "react";

import voice from "../../assets/images/voice-play.png";
import voice_pause from "../../assets/images/voice-pause.png";
import sample1 from "../../assets/images/sample1.jpg";
import sample2 from "../../assets/images/sample2.jpg";
import sample3 from "../../assets/images/sample3.jpg";
import sample4 from "../../assets/images/sample4.jpg";

import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import { OpenCvConsumer, OpenCvProvider } from "opencv-react";
import { HomeContext } from "../context/HomeContext";
import { SimContext } from "../context/SimContext";
import WaterShed from "../WaterShed";
import Tutor from "../features/tutor/Tutor";
import { addHomePageAudioToSteps } from "../features/speech/homePageAudio";

//returns a tab panel
function TabPanel(props) {
  const { children, tabValue, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={tabValue !== index}
      id={`simple-tabpanel-${index}`}
      aria-labelledby={`simple-tab-${index}`}
      {...other}
    >
      {tabValue === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function WatershedPage() {
  const {
    isMobile,
    setIsImageProcessed: setTutorImageProcessed,
    isInstructionOpen,
    setIsInstructionOpen,
    setInstructionsList,
    setTutorSteps,
    tutorSteps,
    startTutor,
    handleSpeechToggle,
    tutorBtnRef,
    isSpeaking,
    isPaused,
    sentences,
    currentSentenceIndex,
    instructionsList,
    closeInstructions,
    setIsTutorOpen,
    setTutorStep,
    setPrevStep,
    setShowWelcome,
    stop,
    isTutorOpen,
    tutorStep,
  } = useContext(HomeContext);
  const { resetTutorSim } = useContext(SimContext);
  const myProcess3Button = useRef(null);
  const shouldStartOutputTutorRef = useRef(false);
  const uploadedImageUrlsRef = useRef([]);
  const [uploadedImageName, setUploadedImageName] = useState(null);
  const [isInputImageAnimationPlaying, setIsInputImageAnimationPlaying] =
    useState(false);
  const [isImageProcessed, setIsImageProcessed] = useState(false);
  const [isAnimationPlaying, setIsAnimationPlaying] = useState(false);
  const [processingSteps, setProcessingSteps] = useState([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const hasProcessedImageRef = useRef(false);
  const watershedSegmentationRef = useRef(null);

  useEffect(
    () => () => uploadedImageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );

  const notifyS = (msg) => {
    toast.success(msg, {
      theme: "dark",
      position: "bottom-left", // Set toast position
      autoClose: 2000, // Toast auto-closes after 3 seconds
      hideProgressBar: false, // Show progress bar
      closeOnClick: true, // Close toast when clicked
      pauseOnHover: true, // Pause when hovered
      draggable: true, // Enable dragging
    });
  };

  const handlePrint = () => {
    window.print(); // Triggers the print dialog
  };

  const [openWaterModal, setOpenWaterModal] = useState(false);
  // The report timer begins when the Watershed experiment page is opened,
  // rather than when the concept-simulation dialog is started.
  const [simulationStartedAt] = useState(() => new Date().toISOString());

  const instr = () => {
    setIsInstructionOpen(true);
  };

  const exp3 = () => {
    setOpenWaterModal(true);
    setIsTutorOpen(false);
    setTutorStep(0);
    setShowWelcome(false);
    stop();
  };

  const [threshold, setThreshold] = useState(0.1);
  const [kernelSize, setKernelSize] = useState("3");

  const stageDetails = [
    ["Original Input Image", "The original image selected or uploaded for watershed segmentation."],
    ["Grayscale Conversion", "Converts the color image into grayscale to simplify image processing."],
    ["Otsu's Thresholding", "Separates foreground objects from the background using automatic threshold selection."],
    ["Morphological Opening", "Removes small noise particles using erosion followed by dilation."],
    ["Distance Transform", "Calculates the distance of foreground pixels from the nearest background pixels to identify object centers."],
    ["Sure Foreground", "Identifies reliable foreground regions using thresholding of the normalized distance map."],
    ["Sure Background", "Uses dilation to estimate the background regions surrounding the foreground objects."],
    ["Unknown Region", "Identifies uncertain pixels by subtracting the sure foreground from the sure background."],
    ["Marker Generation and Labeling", "Assigns unique labels to connected foreground components and prepares markers for watershed segmentation."],
    ["Final Watershed Segmentation", "Separates touching objects and highlights the detected watershed boundaries in red."],
  ];
  const previousStepButtonSx = {
    width: "48%",
    minWidth: "110px",
    height: "42px",
    borderRadius: "8px",
    borderColor: "#64748B",
    backgroundColor: "#64748B",
    color: "#FFFFFF",
    fontWeight: 700,
    "&:hover": { backgroundColor: "#475569", borderColor: "#475569" },
    "&.Mui-disabled": {
      borderColor: "#CBD5E1",
      backgroundColor: "#CBD5E1",
      color: "#64748B",
      opacity: 1,
    },
  };
  const nextStepButtonSx = {
    width: "48%",
    minWidth: "110px",
    height: "42px",
    borderRadius: "8px",
    borderColor: "#1D4ED8",
    backgroundColor: "#1D4ED8",
    color: "#FFFFFF",
    fontWeight: 700,
    "&:hover": { backgroundColor: "#1E40AF", borderColor: "#1E40AF" },
    "&.Mui-disabled": {
      borderColor: "#BFDBFE",
      backgroundColor: "#BFDBFE",
      color: "#1E40AF",
      opacity: 1,
    },
  };

  const matToDataUrl = (mat) => {
    const canvas = document.createElement("canvas");
    cv.imshow(canvas, mat);
    return canvas.toDataURL("image/png");
  };

  const markersToDataUrl = (markers) => {
    const canvas = document.createElement("canvas");
    canvas.width = markers.cols;
    canvas.height = markers.rows;
    const imageData = canvas.getContext("2d").createImageData(markers.cols, markers.rows);
    for (let row = 0; row < markers.rows; row++) {
      for (let col = 0; col < markers.cols; col++) {
        const label = markers.intPtr(row, col)[0];
        const offset = (row * markers.cols + col) * 4;
        imageData.data[offset] = label === 0 ? 0 : (label * 67 + 53) % 256;
        imageData.data[offset + 1] = label === 0 ? 0 : (label * 131 + 97) % 256;
        imageData.data[offset + 2] = label === 0 ? 0 : (label * 193 + 151) % 256;
        imageData.data[offset + 3] = 255;
      }
    }
    canvas.getContext("2d").putImageData(imageData, 0, 0);
    return canvas.toDataURL("image/png");
  };

  function watershedSegmentation(preserveCurrentStep = false) {
    const imageElement = document.getElementById("inputImage");
    if (!imageElement || !window.cv) return;
    const mats = [];
    const keep = (mat) => (mats.push(mat), mat);
    let activeStage = "initialization";
    try {
      const img = keep(cv.imread(imageElement));
      const gray = keep(new cv.Mat());
      const binary = keep(new cv.Mat());
      const opened = keep(new cv.Mat());
      const dist = keep(new cv.Mat());
      const sureFgFloat = keep(new cv.Mat());
      const sureFg = keep(new cv.Mat());
      const sureBg = keep(new cv.Mat());
      const unknown = keep(new cv.Mat());
      const markers = keep(new cv.Mat());
      const markers32S = keep(new cv.Mat());
      const watershedImage = keep(new cv.Mat());

      const steps = [];
      const capture = (index, mat) => {
        const [title, explanation] = stageDetails[index];
        steps.push({ title, explanation, imageUrl: matToDataUrl(mat) });
      };

      activeStage = "Original Input Image";
      capture(0, img);
      activeStage = "Grayscale Conversion";
      cv.cvtColor(img, gray, cv.COLOR_RGBA2GRAY);
      capture(1, gray);
      activeStage = "Otsu's Thresholding";
      cv.threshold(gray, binary, 0, 255, cv.THRESH_BINARY_INV + cv.THRESH_OTSU);
      capture(2, binary);

      const kernel = keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(Number(kernelSize), Number(kernelSize))));
      activeStage = "Morphological Opening";
      cv.morphologyEx(binary, opened, cv.MORPH_OPEN, kernel);
      capture(3, opened);

      activeStage = "Distance Transform";
      cv.distanceTransform(opened, dist, cv.DIST_L2, 5);
      cv.normalize(dist, dist, 0, 1, cv.NORM_MINMAX);
      const distanceView = keep(new cv.Mat());
      dist.convertTo(distanceView, cv.CV_8U, 255);
      capture(4, distanceView);

      activeStage = "Sure Foreground";
      cv.threshold(dist, sureFgFloat, Number(threshold), 1, cv.THRESH_BINARY);
      sureFgFloat.convertTo(sureFg, cv.CV_8U, 255);
      capture(5, sureFg);

      activeStage = "Sure Background";
      cv.dilate(opened, sureBg, kernel);
      capture(6, sureBg);
      activeStage = "Unknown Region";
      cv.subtract(sureBg, sureFg, unknown);
      capture(7, unknown);

      activeStage = "Marker Generation and Labeling";
      cv.connectedComponents(sureFg, markers);
      for (let row = 0; row < markers.rows; row++) {
        for (let col = 0; col < markers.cols; col++) {
          markers.intPtr(row, col)[0] = unknown.ucharAt(row, col) === 255 ? 0 : markers.intPtr(row, col)[0] + 1;
        }
      }
      const [markerTitle, markerExplanation] = stageDetails[8];
      steps.push({
        title: markerTitle,
        explanation: markerExplanation,
        imageUrl: markersToDataUrl(markers),
      });

      activeStage = "Final Watershed Segmentation";
      cv.cvtColor(img, watershedImage, cv.COLOR_RGBA2BGR);
      // Keep the explicit conversion used by the original implementation:
      // watershed requires a single-channel, signed 32-bit marker image.
      markers.convertTo(markers32S, cv.CV_32S);
      cv.watershed(watershedImage, markers32S);
      for (let row = 0; row < markers32S.rows; row++) {
        for (let col = 0; col < markers32S.cols; col++) {
          if (markers32S.intPtr(row, col)[0] === -1) {
            watershedImage.ucharPtr(row, col)[0] = 255;
            watershedImage.ucharPtr(row, col)[1] = 0;
            watershedImage.ucharPtr(row, col)[2] = 0;
          }
        }
      }
      capture(9, watershedImage);
      setProcessingSteps(steps);
      setCurrentStepIndex(
        preserveCurrentStep
          ? Math.min(currentStepIndex, steps.length - 1)
          : 1,
      );
    } catch (error) {
      console.error(`Watershed segmentation failed during ${activeStage}`, error);
      return;
    } finally {
      mats.forEach((mat) => mat.delete());
    }

    hasProcessedImageRef.current = true;
    if (!preserveCurrentStep) {
      shouldStartOutputTutorRef.current = !isTutorOpen && !isImageProcessed;
    }
    setIsImageProcessed(true);
    if (!preserveCurrentStep && !isTutorOpen && isImageProcessed) {
      setShowWelcome(false);
      setTutorStep(8);
      setIsTutorOpen(true);
    }
    setIsAnimationPlaying(true);
    setTimeout(() => {
      setIsAnimationPlaying(false);
    }, 1000);
    // notifyS("Process Completed !!");
  }

  watershedSegmentationRef.current = watershedSegmentation;

  useEffect(() => {
    if (hasProcessedImageRef.current) {
      watershedSegmentationRef.current?.(true);
    }
  }, [threshold, kernelSize]);

  //sets variable which defines which tab is active
  const [tabValue, setTabValue] = useState(2);

  var indexTabValue = tabValue;

  const initialImages = [sample1, sample2, sample3, sample4];

  // State to hold the images
  const [images, setImages] = useState(initialImages);

  const [selectedImage, setSelectedImage] = useState(0);
  const [imageName, setImageName] = useState("");

  const handleImageChange = (event) => {
    hasProcessedImageRef.current = false;
    setIsImageProcessed(false);
    setProcessingSteps([]);
    setCurrentStepIndex(0);
    // Reset tutor step if it's beyond the base steps (index 8 is Action Required)
    if (isTutorOpen && tutorStep >= 8) {
      setTutorStep(8);
    }
    const file = event.target.files?.[0];
    if (file) {
      setUploadedImageName(file.name);
      setIsInputImageAnimationPlaying(true);
      setTimeout(() => {
        setIsInputImageAnimationPlaying(false);
      }, 1200);
      // Create a URL for the image file
      const imageUrl = URL.createObjectURL(file);
      uploadedImageUrlsRef.current.push(imageUrl);

      // Add the new image to the state
      setImages((prevImages) => {
        const updatedImages = [...prevImages, imageUrl];
        return updatedImages;
      });

      // Find the index of the new image in the updated images array
      const foundIndex = images.length; // Since it's being added at the end of the array
      setSelectedImage(foundIndex);
    }
  };

  const handleImageClick = (index) => {
    hasProcessedImageRef.current = false;
    setIsImageProcessed(false);
    setProcessingSteps([]);
    setCurrentStepIndex(0);
    // Reset tutor step if it's beyond the base steps (index 8 is Action Required)
    if (isTutorOpen && tutorStep >= 7) {
      setTutorStep(8);
    }
    setSelectedImage(index);
    setIsInputImageAnimationPlaying(true);
    setTimeout(() => {
      setIsInputImageAnimationPlaying(false);
    }, 500);
    setImageName(`Sample ${index + 1}`);
  };

  const navigateOutputStep = (direction) => {
    const nextStepIndex = currentStepIndex + direction;
    if (nextStepIndex < 1 || nextStepIndex >= processingSteps.length) {
      return;
    }

    setCurrentStepIndex(nextStepIndex);

    const currentTutorStep = tutorSteps[tutorStep];
    const isOutputTutorStep = currentTutorStep?.targetId === "output-image-zone";
    const isOutputActionRequired =
      currentTutorStep?.title === "Action Required" &&
      currentTutorStep?.targetId === "next-button";
    if (isTutorOpen && (isOutputTutorStep || isOutputActionRequired)) {
      const nextTutorStep = tutorSteps.findIndex(
        (step) =>
          step.targetId === "output-image-zone" &&
          step.title === processingSteps[nextStepIndex]?.title,
      );
      if (nextTutorStep !== -1) {
        setPrevStep(tutorStep);
        setTutorStep(nextTutorStep);
      }
    }
  };

  const handleClose4Modal = () => {
    setOpenWaterModal(false); // Close the modal
    resetTutorSim();
    // Reset tutor state
    setIsTutorOpen(false);
    setTutorStep(0);
    setShowWelcome(false);
    // Stop speech completely
    stop();
  };

  // tutor code
  useEffect(() => {
    setTutorImageProcessed(isImageProcessed);
  }, [isImageProcessed, setTutorImageProcessed]);
  // Tutor steps
  useEffect(() => {
    const baseSteps = [
      {
        title: "Welcome",
        audioId: "e7.home.step1.welcome.wav",
        content:
          "Welcome to the Watershed-Based Image Segmentation experiment. This simulation demonstrates how images are interpreted as topographic surfaces and segmented using the flooding principle.",
        targetId: "guided-tutor-btn",

        placement: "bottom",
      },
      {
        title: "Read Instructions",
        audioId: "e7.home.step2.read-instructions.wav",
        content:
          "Click here to view detailed step-by-step instructions about how  Watershed algorithm works and how to perform each operation correctly.",
        targetId: "instruction-btn",
        placement: "bottom",
        offset: [-60, 12],
      },
      {
        title: "Sound Mute or Unmute",
        audioId: "e7.home.step3.sound-mute-unmute'.wav",
        content:
          "Click this button to mute or unmute the guided audio explanation at any time during the experiment.",
        targetId: "sound-btn",
        placement: "bottom",
        offset: [-60, 12],
      },
      {
        title: "Select Input Image",
        audioId: "e7.home.step4.select-input-image.wav",
        content:
          "Choose one of the sample images that will be used as the input image for Watershed segmentation, by default the first image is selected. ",
        targetId: "image-selection-zone",
        placement: "right-start",
        offset: [-80, 12],
      },
      {
        title: "Upload Image",
        audioId: "e7.home.step5.upload-image.wav",
        content:
          "You may also upload your own image to observe how different image structures affect region formation and segmentation boundaries.",
        targetId: "upload-btn-zone",
        placement: "right-start",
        offset: [-35, 22],
      },
      {
        title: "Threshold Selection",
        audioId: "e7.home.step6.threshold-selection.wav",
        content:
          "Set the threshold value to identify reliable foreground regions. These regions are used to generate markers, which influence how the watershed algorithm separates neighboring objects.",
        targetId: "threshold-zone",
        placement: "right",
        offset: [0, 10],
      }
      ,
      {
        title: "Kernel Size",
        audioId: "e7.home.step7.kernel-size.wav",
        content:
          "Select the kernel size used during preprocessing for noise removal and background estimation. This affects marker generation and can influence the final watershed segmentation.",
        targetId: "kernel-size-zone",
        placement: "bottom",
      },

      {
        title: "Process",
        audioId: "e7.home.step8.process.wav",
        content:
          "Click the Process button to perform Watershed segmentation.",
        targetId: "process-button",
        placement: "bottom",
        offset: [-60, 12],
      },
    ];
    if (!isImageProcessed) {
      baseSteps.push({
        title: "Action Required",
        audioId: "e7.home.step9.action-required.wav",
        content: "Click the Process button to continue.",
        targetId: "process-button",
        placement: "top",
        offset: [0, 10],
      });
      setTutorSteps(addHomePageAudioToSteps(baseSteps));
      return;
    }
    baseSteps.push(
  {
    title: "Grayscale Conversion",
    audioId: "e7.home.step10.output1.grayscale-conversion.wav",
    content: "Observe how the original color image is converted into grayscale to simplify further processing.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Otsu's Thresholding",
    audioId: "e7.home.step10.output2.otsus-thresholding.wav",
    content: "Observe how Otsu's method separates foreground objects from the background to create a binary image.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Morphological Opening",
    audioId: "e7.home.step10.output3.morphological-opening.wav",
    content: "Observe how morphological opening removes small noise particles from the binary image.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Distance Transform",
    audioId: "e7.home.step10.output4.distance-transform.wav",
    content: "Observe how the distance transform calculates the distance of foreground pixels from the nearest background pixels.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Sure Foreground",
    audioId: "e7.home.step10.output5.sure-foreground.wav",
    content: "Observe how thresholding identifies the reliable foreground regions representing the centers of objects.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Sure Background",
    audioId: "e7.home.step10.output6.sure-background.wav",
    content: "Observe how dilation expands the foreground regions to estimate the sure background.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Unknown Region",
    audioId: "e7.home.step10.output7.unknown-region.wav",
    content: "Observe how the uncertain region is identified by subtracting the sure foreground from the sure background.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Marker Generation and Labeling",
    audioId: "e7.home.step10.output8.marker-generation-and-labeling.wav",
    content: "Observe how connected components are labeled to generate markers for watershed segmentation.",
    targetId: "output-image-zone",
    placement: "top",
  },
  {
    title: "Final Watershed Segmentation",
    audioId: "e7.home.step10.output9.final-watershed-segmentation.wav",
    content: "Observe how the watershed algorithm separates neighboring objects and highlights their boundaries in red.",
    targetId: "output-image-zone",
    placement: "top",
  }
)
    baseSteps.push({
      title: "Action Required",
      audioId: "e7.home.step.next.action.wav",
      content: "Click the next button to continue.",
      targetId: "next-button",
      placement: "bottom",
      offset: [0, 10],
    });
    baseSteps.push(
      {
        title: "Print Results",
        audioId: "e7.home.step11.print-results.wav",
        content:
          "Click the Print button if you wish to save your experimental results for further analysis.",
        targetId: "print-button",
        placement: "bottom",
        offset: [-60, 12],
      },
      {
        title: "Proceed to Concept – Perform Derivative Convolution",
        audioId: "e7.home.step12.proceed-to-concept.wav",
        content:
          "Must click the Concept button to understand the theory behind topographic surfaces, catchment basins, flooding, and watershed boundaries.",
        targetId: "concept-button",
        placement: "bottom",
        offset: [-60, 12],
      },
    );
    setTutorSteps(addHomePageAudioToSteps(baseSteps));
    if (isImageProcessed && shouldStartOutputTutorRef.current) {
      shouldStartOutputTutorRef.current = false;
      setShowWelcome(false);
      setTutorStep(8);
      setIsTutorOpen(true);
    }
  }, [
    setTutorSteps,
    isImageProcessed,
    setShowWelcome,
    setTutorStep,
    setIsTutorOpen,
  ]);
  // Instructions list
  useEffect(() => {
    setInstructionsList({
      0: [
        "Step 1: Select an image from the available options or upload one using the Upload File button.",
        "Step 2: Set the Threshold.",
        "Step 3: Select the Kernel Shape.",
        "Step 4: Click the Process button to generate the Watershed processing stages. After processing, changing the Threshold or Kernel Shape updates the stages automatically.",
        "Step 5: Use the Next and Previous buttons in the Output Image box to review each stage of the Watershed processing until you get the final segmented result.",
        "Step 6: Click the Print button to print the result.",
        "Note: Click the Concept button to get a detailed explanation.",
      ],
    });
  }, [setInstructionsList]);
  const boldKeywords = [
    "Upload File",
    "Process",
    "Print",
    "Concept",
    "Kernel Shape",
    "Step",
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "Threshold",
    "Note",
  ];

  return (
    <OpenCvProvider>
      <div id="main-box">
        <div id="bottom-footer"> &copy; 2026 Virtual Labs, IIT Roorkee</div>

        <div id="top-header">
          {/* Hamburger Icon for Mobile */}

          {/* Drawer for Mobile View */}

          {/* Tabs for Desktop */}
          <h2 className="header-heading">Watershed Segmentation</h2>
          <div id="header_button">
            <Button
              id="sound-btn"
              title={isSpeaking && !isPaused ? "Pause" : "Play"}
              onClick={handleSpeechToggle}
            >
              <img
                src={isSpeaking && !isPaused ? voice_pause : voice}
                alt="voice"
                style={{ width: "40px", height: "auto" }}
              />
            </Button>

            <Button
              id="instruction-btn"
              style={{
                color: "#1D2A6D",
                backgroundColor: "#ffffffff",
                fontWeight: "bold",
                marginLeft: "10px",
                borderRadius: "20px",
                padding: "5px 15px",
              }}
              onClick={instr}
            >
              Instructions
            </Button>
            <Button
              id="guided-tutor-btn"
              ref={tutorBtnRef}
              onClick={() => startTutor()}
            >
              {isMobile ? "Tutor" : "Guided Tutor"}
            </Button>
          </div>
          {/* Instructions Modal */}
          <Dialog
            open={isInstructionOpen}
            onClose={closeInstructions}
            aria-labelledby="instructions-dialog-title"
            aria-describedby="instructions-dialog-description"
            style={{ height: "80%" }}
          >
            <DialogTitle id="instructions-dialog-title">
              Instructions – Run Length Encoding
            </DialogTitle>

            <DialogContent style={{ paddingTop: "10px" }}>
              <ul style={{ lineHeight: "1.8", listStyleType: "none" }}>
                {instructionsList[0]?.map((step, index) => {
                  // Find if this step contains the currently spoken sentence
                  // This is a bit tricky because useSpeechController splits by sentences
                  // but each step in instructionsList might be one or more sentences.
                  // For simplicity, we'll check if the current sentence is part of this step.
                  const isCurrentStepSpeaking =
                    isSpeaking &&
                    !isPaused &&
                    isInstructionOpen &&
                    sentences[currentSentenceIndex] &&
                    step.includes(sentences[currentSentenceIndex]);

                  return (
                    <li
                      key={index}
                      className={
                        isCurrentStepSpeaking ? "highlight-sentence" : ""
                      }
                      style={{
                        transition: "background-color 0.3s ease",
                        borderRadius: "4px",
                        padding: "2px 4px",
                      }}
                    >
                      {step
                        .split(new RegExp(`(${boldKeywords.join("|")})`, "g"))
                        .map((part, i) =>
                          boldKeywords.includes(part) ? (
                            <strong key={i}>{part}</strong>
                          ) : (
                            part
                          ),
                        )}
                    </li>
                  );
                })}
              </ul>
            </DialogContent>

            <DialogActions>
              <Button
                onClick={closeInstructions}
                color="primary"
                style={{
                  borderRadius: "20px",
                  backgroundColor: "#162882ff",
                  color: "#ffffffff",
                  width: "10%",
                  height: "40px",
                }}
              >
                Close
              </Button>
            </DialogActions>
          </Dialog>
        </div>

        <div id="mainbox" style={{ top: "50px" }}>
          <TabPanel tabValue={tabValue} index={2}>
            <div class="flex-container">
              <div class="flex-item-left">
                <div id="left_bar">
                  <Box
                    sx={{
                      width: "100%",
                      height: "85%",
                      display: "flex",
                      flexDirection: "column",
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 2,
                      backgroundColor: "#ffffffff",
                      boxShadow: `
    0 4px 8px rgba(0,0,0,0.15),
    0 8px 16px rgba(0,0,0,0.10),
    0 16px 24px rgba(0,0,0,0.05)
  `,
                      transition: "all 0.3s ease-in-out",
                      "&:hover": {
                        transform: "translateY(-4px)",
                        boxShadow: `
      0 6px 12px rgba(0,0,0,0.2),
      0 12px 24px rgba(0,0,0,0.15),
      0 20px 40px rgba(0,0,0,0.1)
    `,
                      },
                    }}
                  >
                    <Box
                      className="headleftbar"
                      sx={{
                        p: 0,
                        alignItems: "center",
                        borderBottom: 1,
                        borderTopLeftRadius: 8,
                        borderTopRightRadius: 8,
                        borderColor: "divider",
                        backgroundColor: "#CDD5E7",
                        color: "#1D2A6D",
                        height: "50px",
                        display: "flex",
                        alignContent: "center",
                        justifyContent: "center",
                      }}
                    >
                      <h3 style={{ margin: "5px 0px" }}>
                        Watershed Segmentation Tools
                      </h3>
                    </Box>
                    <Box
                      sx={{
                        p: 2,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                        alignContent: "center",
                        justifyContent: "center",
                        textAlign: "center",
                        "&::-webkit-scrollbar": { width: "5px" },
                        "&::-webkit-scrollbar-thumb": {
                          backgroundColor: "#555",
                          borderRadius: 2,
                        },
                      }}
                    >
                      <div class="contentog">
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Choose an Image:
                        </h4>

                        <div
                          id="image-selection-zone"
                          className="image-grid"
                          sx={{
                            width: "100%",
                            position: "relative",
                            alignContent: "center",
                            justifyContent: "center",
                            textAlign: "center",
                          }}
                        >
                          <div
                            id="row"
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              gap: "5px",
                              marginBottom: "5px",
                            }}
                          >
                            <div
                              className="gridImage gridImageOne"
                              onClick={() => handleImageClick(0)}
                            >
                              <img
                                src={sample1}
                                alt="Sample 3"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                            <div
                              className="gridImage gridImageTwo"
                              onClick={() => handleImageClick(1)}
                            >
                              <img
                                src={sample2}
                                alt="Sample 4"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                          </div>
                          <div
                            id="row"
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              gap: "5px",
                            }}
                          >
                            <div
                              className="gridImage gridImageThree"
                              onClick={() => handleImageClick(2)}
                            >
                              <img
                                src={sample3}
                                alt="Sample 3"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                            <div
                              className="gridImage gridImageFour"
                              onClick={() => handleImageClick(3)}
                            >
                              <img
                                src={sample4}
                                alt="Sample 4"
                                style={{ width: "100%", height: "auto" }}
                              />
                            </div>
                          </div>
                        </div>

                        <div style={{ marginTop: "15px", textAlign: "center" }}>
                          <label
                            id="upload-btn-zone"
                            htmlFor="file-upload"
                            className="upload-btn"
                          >
                            <svg
                              className="upload-icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M12 16V4" />
                              <path d="M8 8l4-4 4 4" />
                              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                            </svg>
                            Upload file
                          </label>

                          <input
                            id="file-upload"
                            type="file"
                            accept="image/*"
                            onChange={handleImageChange}
                            hidden
                          />
                        </div>
                        {uploadedImageName && (
                          <p className="upload-success">
                            {uploadedImageName} image uploaded
                          </p>
                        )}
                      </div>
                      <div>
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Threshold:{" "}
                          <span style={{ color: "#FF2929" }}>{threshold}</span>
                        </h4>

                        <Slider
                          id="threshold-zone"
                          value={threshold}
                          onChange={(e, newValue) => setThreshold(newValue)}
                          step={0.1}
                          min={0.1}
                          max={0.9}
                          valueLabelDisplay="auto"
                          sx={{ color: "#1D2A6D" }}
                        />

                        <div>
                          <h4
                            style={{
                              margin: "5px 0px",
                              textAlign: "left",
                              color: "#444444",
                            }}
                          >
                            Kernel Shape:{" "}
                            <span style={{ color: "#FF2929" }}>
                              {kernelSize}
                            </span>
                          </h4>

                          <Select
                            id="kernel-size-zone"
                            className="derivative-btn"
                            value={kernelSize}
                            onChange={(e) => setKernelSize(e.target.value)}
                            sx={{
                              marginBottom: "10px",
                              border: "1px solid #1D2A6D",
                              borderRadius: "4px",
                              "& .MuiSelect-icon": {
                                // Caret (dropdown icon) color
                                color: "#1D2A6D",
                              },
                              "& .MuiSelect-select": {
                                // Remove padding inside the Select (input box)
                                paddingTop: 1,
                                paddingBottom: 1,
                                color: "#1D2A6D",
                              },
                            }}
                          >
                            {[3, 5, 7, 9].map((size) => (
                              <MenuItem key={size} value={size}>
                                {size}
                              </MenuItem>
                            ))}
                          </Select>
                        </div>
                      </div>
                    </Box>
                  </Box>
                </div>
              </div>

              <div class="flex-item-right">
                <div class="content">
                  <h2 style={{ margin: "5px 0px" }}>Watershed Segmentation</h2>
                  <h4 style={{ margin: "5px 0px", color: "#444444" }}>
                    In this experiment we are going to check how watershed
                    segmentation works.
                  </h4>
                </div>

                <div class="input_output">
                  <div id="sampling_area">
                    <Box
                      sx={{
                        width: "50%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        border: 1,
                        borderColor: isInputImageAnimationPlaying
                          ? "#1C2A6D"
                          : "#9e9e9ec6",
                        borderRadius: 2,
                        backgroundColor: "#ffffff",

                        boxShadow:
                          isInputImageAnimationPlaying === true
                            ? `0 0 0 3px rgba(28, 42, 109, 0.25),
           0 8px 24px rgba(28, 42, 109, 0.35)`
                            : `
           0 4px 8px rgba(0,0,0,0.15),
           0 8px 16px rgba(0,0,0,0.10),
           0 16px 24px rgba(0,0,0,0.05)
         `,

                        transform: isInputImageAnimationPlaying
                          ? "scale(1.02)"
                          : "scale(1)",

                        transition: "all 0.4s ease-in-out",

                        animation: isInputImageAnimationPlaying
                          ? "highlightPulse 1.2s ease-in-out 2"
                          : "none",

                        "&:hover": {
                          transform: "translateY(-4px)",
                        },
                      }}
                    >
                      <Box
                        sx={{
                          p: 2,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: " #EAF2F9",
                          color: "#1D2A6D",
                          display: "flex",
                          height: "10px",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          borderTopLeftRadius: 8,
                          borderTopRightRadius: 8,
                        }}
                      >
                        <h4 style={{ margin: "5px 0px" }}>Input Image</h4>
                      </Box>
                      <Box
                        sx={{
                          p: 2,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                        }}
                      >
                        <img
                          id="inputImage"
                          src={images[selectedImage]}
                          alt="Input Image"
                        />
                      </Box>
                    </Box>
                    <Box
                      id="output-image-zone"
                      sx={{
                        width: "auto",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        border: 1,
                        borderColor: isAnimationPlaying
                          ? "#1C2A6D"
                          : "#9e9e9ec6",
                        borderRadius: 2,
                        backgroundColor: "#ffffff",

                        boxShadow:
                          isAnimationPlaying === true
                            ? `0 0 0 3px rgba(28, 42, 109, 0.25),
           0 8px 24px rgba(28, 42, 109, 0.35)`
                            : `
           0 4px 8px rgba(0,0,0,0.15),
           0 8px 16px rgba(0,0,0,0.10),
           0 16px 24px rgba(0,0,0,0.05)
         `,

                        transform: isAnimationPlaying
                          ? "scale(1.02)"
                          : "scale(1)",

                        transition: "all 0.4s ease-in-out",

                        animation: isAnimationPlaying
                          ? "highlightPulse 1.2s ease-in-out 2"
                          : "none",

                        "&:hover": {
                          transform: "translateY(-4px)",
                        },
                      }}
                    >
                      <Box
                        sx={{
                          p: 2,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: " #EAF2F9",
                          color: "#1D2A6D",
                          display: "flex",
                          height: "10px",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          borderTopLeftRadius: 8,
                          borderTopRightRadius: 8,
                        }}
                      >
                        <h4 style={{ margin: "5px 0px" }}>Output Image</h4>
                      </Box>
                      <Box
                        sx={{
                          p: 2,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                        }}
                      >
                        {isImageProcessed && processingSteps[currentStepIndex] && (
                          <>
                            <h4
                              style={{
                                color: "#1D2A6D",
                                margin: "0 0 2px",
                                textAlign: "center",
                              }}
                            >
                              {processingSteps[currentStepIndex].title}
                            </h4>
                            <p
                              style={{
                                margin: "0 0 10px",
                                color: "#555",
                                fontSize: "0.85rem",
                              }}
                            >
                              Step {currentStepIndex} of {processingSteps.length - 1}
                            </p>
                            <img
                              src={processingSteps[currentStepIndex].imageUrl}
                              alt={processingSteps[currentStepIndex].title}
                              style={{
                                maxWidth: "100%",
                                minHeight: "190px",
                                objectFit: "contain",
                              }}
                            />
                            <p
                              style={{
                                margin: "10px 0",
                                color: "#444",
                                fontSize: "0.85rem",
                                textAlign: "center",
                              }}
                            >
                              {processingSteps[currentStepIndex].explanation}
                            </p>
                            <div
                              style={{
                                display: "flex",
                                width: "100%",
                                justifyContent: "space-between",
                                gap: "10px",
                              }}
                            >
                              <Button
                                className="tool_btn"
                                disabled={currentStepIndex <= 1}
                                onClick={() => navigateOutputStep(-1)}
                                variant="contained"
                                sx={previousStepButtonSx}
                              >
                                Previous
                              </Button>
                              <Button
                                id="next-button"
                                className="tool_btn"
                                disabled={currentStepIndex === processingSteps.length - 1}
                                onClick={() => navigateOutputStep(1)}
                                variant="contained"
                                sx={nextStepButtonSx}
                              >
                                Next
                              </Button>
                            </div>
                          </>
                        )}
                        {isImageProcessed === false && (
                          <div className="process-message-container">
                            <div className="placeholder-content">
                              <div className="file-icon">
                                {" "}
                                <svg
                                  viewBox="0 0 24 24"
                                  width="20"
                                  height="20"
                                  stroke="currentColor"
                                  stroke-width="2"
                                  fill="none"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  class="css-i6dzq1"
                                >
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                  <polyline points="14 2 14 8 20 8"></polyline>
                                  <line x1="16" y1="13" x2="8" y2="13"></line>
                                  <line x1="16" y1="17" x2="8" y2="17"></line>
                                  <polyline points="10 9 9 9 8 9"></polyline>
                                </svg>
                              </div>
                              <p>Process an image to view results.</p>
                            </div>
                          </div>
                        )}
                      </Box>
                    </Box>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    justifyContent: "space-evenly",
                    flexWrap: "wrap",
                    alignContent: "center",
                  }}
                >
                  <Button
                    id="process-button"
                    ref={myProcess3Button}
                    class="tool_btn"
                    onClick={() => watershedSegmentation()}
                    variant="outlined"
                    sx={{ borderColor: "#1D2A6D", color: "#1D2A6D" }}
                  >
                    Process
                    <svg class="icon" viewBox="0 0 30 30" fill="currentColor">
                      <path d="M 19.664062 0 C 19.423063 0 19.217828 0.17120313 19.173828 0.40820312 L 18.953125 1.5839844 C 18.896125 1.8889844 18.654609 2.1166875 18.349609 2.1796875 C 18.065609 2.2386875 17.785672 2.3123906 17.513672 2.4003906 C 17.218672 2.4963906 16.897313 2.4205469 16.695312 2.1855469 L 15.919922 1.2792969 C 15.762922 1.0962969 15.498062 1.0528281 15.289062 1.1738281 L 14.710938 1.5078125 C 14.502937 1.6278125 14.408281 1.8804219 14.488281 2.1074219 L 14.884766 3.234375 C 14.987766 3.526375 14.893109 3.8437813 14.662109 4.0507812 C 14.447109 4.2437812 14.243781 4.4471094 14.050781 4.6621094 C 13.843781 4.8931094 13.526375 4.9897187 13.234375 4.8867188 L 12.105469 4.4882812 C 11.878469 4.4082812 11.627813 4.5019375 11.507812 4.7109375 L 11.171875 5.2910156 C 11.051875 5.4990156 11.097297 5.764875 11.279297 5.921875 L 11.376953 6.0058594 C 12.559953 6.0258594 13.572016 6.8720625 13.791016 8.0390625 L 13.851562 8.3574219 L 14.060547 8.1113281 C 14.519547 7.5773281 15.162172 7.2869531 15.826172 7.2519531 C 16.722172 5.8969531 18.255 5 20 5 C 22.761 5 25 7.239 25 10 C 25 11.745 24.103047 13.277875 22.748047 14.171875 C 22.713047 14.835875 22.422672 15.4795 21.888672 15.9375 L 21.642578 16.146484 L 21.960938 16.207031 C 23.127938 16.426031 23.974141 17.438094 23.994141 18.621094 L 24.078125 18.71875 C 24.235125 18.90175 24.499984 18.947172 24.708984 18.826172 L 25.289062 18.490234 C 25.497062 18.370234 25.591719 18.119578 25.511719 17.892578 L 25.113281 16.763672 C 25.010281 16.471672 25.106891 16.154266 25.337891 15.947266 C 25.552891 15.754266 25.756219 15.550938 25.949219 15.335938 C 26.156219 15.104938 26.473625 15.010281 26.765625 15.113281 L 27.892578 15.509766 C 28.119578 15.589766 28.372187 15.496109 28.492188 15.287109 L 28.826172 14.707031 C 28.946172 14.499031 28.902703 14.235125 28.720703 14.078125 L 27.814453 13.300781 C 27.579453 13.098781 27.503609 12.777422 27.599609 12.482422 C 27.687609 12.210422 27.761312 11.932438 27.820312 11.648438 C 27.883312 11.344437 28.111016 11.102922 28.416016 11.044922 L 29.591797 10.822266 C 29.828797 10.781266 30 10.576938 30 10.335938 L 30 9.6640625 C 30 9.4230625 29.828797 9.2178281 29.591797 9.1738281 L 28.416016 8.953125 C 28.111016 8.896125 27.883312 8.6546094 27.820312 8.3496094 C 27.761312 8.0656094 27.687609 7.7856719 27.599609 7.5136719 C 27.503609 7.2186719 27.579453 6.8973125 27.814453 6.6953125 L 28.720703 5.9199219 C 28.903703 5.7629219 28.947172 5.4980625 28.826172 5.2890625 L 28.492188 4.7109375 C 28.372187 4.5029375 28.119578 4.4082812 27.892578 4.4882812 L 26.765625 4.8847656 C 26.473625 4.9877656 26.156219 4.8931094 25.949219 4.6621094 C 25.756219 4.4471094 25.552891 4.2437813 25.337891 4.0507812 C 25.106891 3.8437813 25.010281 3.526375 25.113281 3.234375 L 25.511719 2.1054688 C 25.591719 1.8784687 25.498063 1.6278125 25.289062 1.5078125 L 24.708984 1.171875 C 24.500984 1.051875 24.235125 1.0972969 24.078125 1.2792969 L 23.302734 2.1855469 C 23.100734 2.4205469 22.779375 2.4963906 22.484375 2.4003906 C 22.212375 2.3123906 21.932438 2.2386875 21.648438 2.1796875 C 21.344438 2.1166875 21.102922 1.8870312 21.044922 1.5820312 L 20.824219 0.40625 C 20.782219 0.17025 20.576937 0 20.335938 0 L 19.664062 0 z M 10.664062 8 C 10.423063 8 10.217828 8.17025 10.173828 8.40625 L 9.9882812 9.3945312 C 9.9112813 9.8055313 9.5838281 10.108406 9.1738281 10.191406 C 8.8328281 10.260406 8.497875 10.348078 8.171875 10.455078 C 7.775875 10.585078 7.3413125 10.487875 7.0703125 10.171875 L 6.4199219 9.4121094 C 6.2629219 9.2301094 5.9970625 9.1866406 5.7890625 9.3066406 L 5.2109375 9.640625 C 5.0019375 9.760625 4.9082812 10.013234 4.9882812 10.240234 L 5.3242188 11.191406 C 5.4622188 11.585406 5.3305312 12.009109 5.0195312 12.287109 C 4.7625312 12.517109 4.5180625 12.760578 4.2890625 13.017578 C 4.0110625 13.328578 3.5873594 13.460266 3.1933594 13.322266 L 2.2402344 12.988281 C 2.0132344 12.908281 1.7625781 13.002937 1.6425781 13.210938 L 1.3066406 13.789062 C 1.1856406 13.998062 1.2310625 14.262922 1.4140625 14.419922 L 2.1738281 15.070312 C 2.4898281 15.341313 2.5870312 15.775875 2.4570312 16.171875 C 2.3500312 16.497875 2.2623594 16.832828 2.1933594 17.173828 C 2.1103594 17.583828 1.8074844 17.911281 1.3964844 17.988281 L 0.40820312 18.173828 C 0.17120313 18.217828 0 18.423063 0 18.664062 L 0 19.335938 C 0 19.576937 0.17025 19.782172 0.40625 19.826172 L 1.3945312 20.011719 C 1.8055312 20.088719 2.1084062 20.416172 2.1914062 20.826172 C 2.2604063 21.168172 2.3480781 21.502125 2.4550781 21.828125 C 2.5850781 22.224125 2.487875 22.658687 2.171875 22.929688 L 1.4121094 23.580078 C 1.2301094 23.737078 1.1866406 24.002938 1.3066406 24.210938 L 1.640625 24.789062 C 1.760625 24.998062 2.0132344 25.091719 2.2402344 25.011719 L 3.1914062 24.675781 C 3.5854063 24.537781 4.0091094 24.669469 4.2871094 24.980469 C 4.5171094 25.237469 4.7605781 25.481938 5.0175781 25.710938 C 5.3285781 25.988937 5.4602656 26.412641 5.3222656 26.806641 L 4.9882812 27.759766 C 4.9082812 27.986766 5.0029375 28.237422 5.2109375 28.357422 L 5.7890625 28.693359 C 5.9980625 28.814359 6.2629219 28.768937 6.4199219 28.585938 L 7.0703125 27.826172 C 7.3413125 27.510172 7.775875 27.412969 8.171875 27.542969 C 8.497875 27.649969 8.8328281 27.737641 9.1738281 27.806641 C 9.5838281 27.889641 9.9112813 28.192516 9.9882812 28.603516 L 10.173828 29.591797 C 10.217828 29.828797 10.423063 30 10.664062 30 L 11.335938 30 C 11.576938 30 11.782219 29.82875 11.824219 29.59375 L 12.009766 28.605469 C 12.086766 28.194469 12.414219 27.891594 12.824219 27.808594 C 13.166219 27.739594 13.500172 27.651922 13.826172 27.544922 C 14.222172 27.414922 14.656734 27.512125 14.927734 27.828125 L 15.578125 28.587891 C 15.735125 28.769891 15.999031 28.815313 16.207031 28.695312 L 16.787109 28.359375 C 16.996109 28.239375 17.089766 27.988719 17.009766 27.761719 L 16.675781 26.808594 C 16.537781 26.414594 16.669469 25.990891 16.980469 25.712891 C 17.237469 25.482891 17.481938 25.239422 17.710938 24.982422 C 17.988937 24.671422 18.413641 24.539734 18.806641 24.677734 L 19.759766 25.011719 C 19.986766 25.091719 20.237422 24.997062 20.357422 24.789062 L 20.693359 24.210938 C 20.814359 24.001937 20.768937 23.737078 20.585938 23.580078 L 19.826172 22.929688 C 19.510172 22.658688 19.412969 22.224125 19.542969 21.828125 C 19.649969 21.502125 19.737641 21.167172 19.806641 20.826172 C 19.889641 20.416172 20.192516 20.088719 20.603516 20.011719 L 21.591797 19.826172 C 21.828797 19.782172 22 19.576937 22 19.335938 L 22 18.664062 C 22 18.423063 21.82875 18.218781 21.59375 18.175781 L 20.605469 17.990234 C 20.194469 17.913234 19.891594 17.583828 19.808594 17.173828 C 19.739594 16.832828 19.651922 16.497875 19.544922 16.171875 C 19.414922 15.775875 19.512125 15.343266 19.828125 15.072266 L 20.587891 14.421875 C 20.769891 14.264875 20.815313 13.999016 20.695312 13.791016 L 20.359375 13.210938 C 20.239375 13.001937 19.988719 12.908281 19.761719 12.988281 L 18.808594 13.324219 C 18.414594 13.462219 17.990891 13.330531 17.712891 13.019531 C 17.482891 12.762531 17.239422 12.518062 16.982422 12.289062 C 16.671422 12.011063 16.539734 11.587359 16.677734 11.193359 L 17.011719 10.240234 C 17.091719 10.013234 16.997062 9.7625781 16.789062 9.6425781 L 16.210938 9.3066406 C 16.001938 9.1856406 15.737078 9.2310625 15.580078 9.4140625 L 14.929688 10.173828 C 14.658687 10.489828 14.224125 10.587031 13.828125 10.457031 C 13.502125 10.350031 13.167172 10.262359 12.826172 10.193359 C 12.416172 10.110359 12.088719 9.8074844 12.011719 9.3964844 L 11.826172 8.4082031 C 11.782172 8.1712031 11.576937 8 11.335938 8 L 10.664062 8 z M 20 9 A 1 1 0 0 0 19 10 A 1 1 0 0 0 20 11 A 1 1 0 0 0 21 10 A 1 1 0 0 0 20 9 z M 11 13 C 14.314 13 17 15.686 17 19 C 17 22.314 14.314 25 11 25 C 7.686 25 5 22.314 5 19 C 5 15.686 7.686 13 11 13 z M 11 17 C 9.895 17 9 17.895 9 19 C 9 20.105 9.895 21 11 21 C 12.105 21 13 20.105 13 19 C 13 17.895 12.105 17 11 17 z"></path>
                    </svg>
                  </Button>
                  <Button
                    id="print-button"
                    class="tool_btn print_btn"
                    onClick={handlePrint}
                    variant="outlined"
                    sx={{ borderColor: "#1D2A6D", color: "#1D2A6D" }}
                  >
                    Print
                    <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 8V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2v3h2c1.1 0 2 .9 2 2v8c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V10c0-1.1.9-2 2-2h2zm2-3h8V5H8v3zM4 10v8h16V10H4zm8 10h-2v2h2v-2z" />
                    </svg>
                  </Button>

                  <Button
                    id="concept-button"
                    class="tool_btn"
                    onClick={exp3}
                    variant="outlined"
                    sx={{ borderColor: "#1D2A6D", color: "#1D2A6D" }}
                  >
                    Concept
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="white"
                      width="24px"
                      height="24px"
                      viewBox="0 0 24 24"
                    >
                      <path d="M20 3H4c-1.103 0-2 .897-2 2v14c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2V5c0-1.103-.897-2-2-2zM4 19V5h16l.002 14H4z" />
                      <path d="M6 7h12v2H6zm0 4h12v2H6zm0 4h6v2H6z" />
                    </svg>
                  </Button>
                </div>

                {/* ToastContainer must be placed somewhere in the component tree */}
                <ToastContainer />
                {/* Explanation Modal */}
                <Dialog
                  open={openWaterModal}
                  onClose={handleClose4Modal}
                  aria-labelledby="explanation-dialog-title"
                  aria-describedby="explanation-dialog-description"
                  PaperProps={{
                    id: "explanation-dialog",
                  }}
                >
                  {/* <DialogTitle id="instructions-dialog-title">
                    <div style={{ width: "50%" }}> Watershed Concept</div>
                    <div
                      style={{
                        width: "50%",
                        justifyContent: "flex-end",
                        display: "flex",
                      }}
                    >
                      <Button
                        onClick={handleClose4Modal}
                        color="primary"
                        style={{
                          backgroundColor: "beige",
                          width: "fit-content",
                          height: "fit-content",
                        }}
                      >
                        Close
                      </Button>
                    </div>
                  </DialogTitle> */}

                  <DialogContent sx={{ padding: "0px", height: "1300px" }}>
                    {openWaterModal && (
                      <WaterShed
                        handleClose4Modal={handleClose4Modal}
                        simulationStartedAt={simulationStartedAt}
                      />
                    )}
                    {/* {WaterShed()} */}
                  </DialogContent>
                </Dialog>
                {/* tutor modal */}
                <Tutor />
              </div>
            </div>
          </TabPanel>
        </div>
      </div>
    </OpenCvProvider>
  );
}

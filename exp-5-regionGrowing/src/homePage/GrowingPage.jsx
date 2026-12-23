import "../App.css";
import Box from "@mui/material/Box";
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import Button from "../components/styledButton";
import { useState, useRef, useEffect } from "react";

import voice from "../assets/voice-play.png";
import voice_pause from "../assets/voice-pause.png";
import sample1 from "../assets/s1.jpg";
import sample2 from "../assets/sample2.jpg";
import sample3 from "../assets/sample3.jpg";
import sample4 from "../assets/sample4.jpg";

import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import { RegionGrowing } from "../components/RegionGrowing";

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

function isFixedSeedMatch(candidateIntensity, seedIntensity, threshold) {
  return Math.abs(candidateIntensity - seedIntensity) <= threshold;
}

function isRegionMeanMatch(
  candidateIntensity,
  regionSum,
  regionCount,
  threshold,
) {
  const mean = regionSum / regionCount;
  return Math.abs(candidateIntensity - mean) <= threshold;
}

function isStdDevMatch(
  candidateIntensity,
  regionSum,
  regionSumSq,
  regionCount,
  threshold,
) {
  const nextVariance =
    (regionSumSq + candidateIntensity ** 2) / (regionCount + 1) -
    ((regionSum + candidateIntensity) / (regionCount + 1)) ** 2;
  return Math.sqrt(Math.max(0, nextVariance)) <= threshold;
}

export default function GrowingPage() {
  const myProcess1Button = useRef(null);
  const animationTimeoutRef = useRef(null);
  const inputHighlightTimeoutRef = useRef(null);
  const uploadedImageUrlsRef = useRef([]);

  const notifyS = (msg) => {
    toast.success(msg, {
      theme: "dark",
      position: "bottom-right", // Set toast position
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

  const [openInstructionsModal, setOpenInstructionsModal] = useState(false);
  const [openRegionModal, setOpenRegionModal] = useState(false);
  const [isImageProcessed, setIsImageProcessed] = useState(false);
  const [isAnimationPlaying, setIsAnimationPlaying] = useState(false);
  const [isInputImageHighlighted, setIsInputImageHighlighted] = useState(false);
  const [uploadedImageName, setUploadedImageName] = useState(null);

  const instr = () => {
    setOpenInstructionsModal(true);
  };

  const exp = () => {
    setOpenRegionModal(true);
  };

  const voicePause = useRef(null);
  const voicePlay = useRef(null);

  const instructionsList = {
    0: [
      "Select an image from the available options or upload one using the Upload File button.",
      "Select a seed pixel in the input image.",
      "Select a homogeneity criterion (Absolute intensity difference, Region Mean, or Std Deviation).",
      "Set the threshold value using the slider.",
      "Set the pixel connectivity (4-Connectivity or 8-Connectivity).",
      "Click the Process button to continue.",
      "Click the Print button to print the result.",
      "Note: Click the Concept button to get a detailed explanation.",
    ],
  };

  const getInstructions = () => {
    const steps = instructionsList[indexTabValue];
    if (!steps) return <p>No instructions available.</p>;

    const normalSteps = [];
    const notes = [];

    steps.forEach((step) => {
      if (step.trim().startsWith("Note:")) {
        const noteHtml = step
          .replace(/(Concept)/g, "<b>$1</b>")
          .replace(/^Note:/, '<b style="color:blue">Note:</b>');
        notes.push(noteHtml);
      } else {
        const stepHtml = step.replace(
          /(Upload File|threshold|homogeneity criterion| seed pixel|connectivity|Process|Print|Kernel Shape|Lower|Upper|Threshold|Standard Deviation Threshold|Size Threshold)/g,
          "<b>$1</b>",
        );
        normalSteps.push(stepHtml);
      }
    });

    return (
      <div>
        <ol>
          {normalSteps.map((html, idx) => (
            <li key={idx} dangerouslySetInnerHTML={{ __html: html }} />
          ))}
        </ol>
        {notes.map((note, idx) => (
          <p key={`note-${idx}`} dangerouslySetInnerHTML={{ __html: note }} />
        ))}
      </div>
    );
  };

  // These states are deliberately independent visual layers: selected seed,
  // transient hover information, and the completed segmentation mask.
  const [seed, setSeed] = useState(null);
  const [seedPromptError, setSeedPromptError] = useState(false);
  const [hoveredPixel, setHoveredPixel] = useState(null);
  const [criterion, setCriterion] = useState("seed");
  const [threshold, setThreshold] = useState(25);
  const [connectivity, setConnectivity] = useState(4);
  const [segmentation, setSegmentation] = useState(null);
  const inputImageRef = useRef(null);
  const sourceCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const finalCanvasRef = useRef(null);
  const processImageRef = useRef(null);
  const hasProcessedImageRef = useRef(false);
  const [imageDimensions, setImageDimensions] = useState(null);

  const notifyE = (msg) => {
    toast.error(msg, {
      theme: "dark",
      position: "top-right",
      autoClose: 3000,
    });
  };

  const clearSegmentation = () => {
    hasProcessedImageRef.current = false;
    setSegmentation(null);
    setIsImageProcessed(false);
    setIsAnimationPlaying(false);
    window.clearTimeout(animationTimeoutRef.current);
  };

  const highlightInputImage = () => {
    setIsInputImageHighlighted(true);
    window.clearTimeout(inputHighlightTimeoutRef.current);
    inputHighlightTimeoutRef.current = window.setTimeout(
      () => setIsInputImageHighlighted(false),
      3000,
    );
  };

  const getImagePoint = (event) => {
    const image = event.currentTarget;
    if (!image.complete || !image.naturalWidth || !image.naturalHeight)
      return null;
    const rect = image.getBoundingClientRect();
    if (
      !rect.width ||
      !rect.height ||
      event.clientX < rect.left ||
      event.clientX >= rect.right ||
      event.clientY < rect.top ||
      event.clientY >= rect.bottom
    )
      return null;
    return {
      x: Math.min(
        image.naturalWidth - 1,
        Math.floor(
          ((event.clientX - rect.left) / rect.width) * image.naturalWidth,
        ),
      ),
      y: Math.min(
        image.naturalHeight - 1,
        Math.floor(
          ((event.clientY - rect.top) / rect.height) * image.naturalHeight,
        ),
      ),
    };
  };

  const getIntensity = (point) => {
    const context = sourceCanvasRef.current?.getContext("2d", {
      willReadFrequently: true,
    });
    if (!context || !point) return null;
    const [red, green, blue] = context.getImageData(
      point.x,
      point.y,
      1,
      1,
    ).data;
    return Math.round((red + green + blue) / 3);
  };

  const handleMouseMove = (event) => {
    const point = getImagePoint(event);
    if (!point) return;
    setHoveredPixel({ ...point, intensity: getIntensity(point) });
  };

  const handleImageLoad = () => {
    const image = inputImageRef.current;
    if (!image?.naturalWidth) return;
    const canvas = sourceCanvasRef.current;
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas
      .getContext("2d", { willReadFrequently: true })
      .drawImage(image, 0, 0);
    setImageDimensions({
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
  };

  const confirmSeed = (event) => {
    const point = getImagePoint(event);
    if (!point) return;
    setSeed({ ...point, intensity: getIntensity(point) });
    setSeedPromptError(false);
    setHoveredPixel(null);
    clearSegmentation();
  };

  const processImage = ({ silent = false } = {}) => {
    if (!seed || !imageDimensions || !sourceCanvasRef.current) {
      setSeedPromptError(true);
      if (!silent) {
        notifyE("Select a seed pixel in the input image before processing.");
      }
      return;
    }

    const context = sourceCanvasRef.current.getContext("2d", {
      willReadFrequently: true,
    });
    const { width, height } = imageDimensions;
    const pixels = context.getImageData(0, 0, width, height).data;
    const intensity = (index) =>
      Math.round(
        (pixels[index * 4] + pixels[index * 4 + 1] + pixels[index * 4 + 2]) / 3,
      );
    const seedIndex = seed.y * width + seed.x;
    const seedIntensity = intensity(seedIndex);
    let regionSum = seedIntensity;
    let regionSumSq = seedIntensity ** 2;
    let regionCount = 1;
    const visited = new Uint8Array(width * height);
    const mask = new Uint8Array(width * height);
    const queue = [seedIndex];
    visited[seedIndex] = 1;
    mask[seedIndex] = 1;
    const directions =
      connectivity === 8
        ? [
            [-1, -1],
            [-1, 0],
            [-1, 1],
            [0, -1],
            [0, 1],
            [1, -1],
            [1, 0],
            [1, 1],
          ]
        : [
            [-1, 0],
            [0, -1],
            [0, 1],
            [1, 0],
          ];

    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head];
      const row = Math.floor(current / width);
      const column = current % width;
      directions.forEach(([deltaRow, deltaColumn]) => {
        const nextRow = row + deltaRow;
        const nextColumn = column + deltaColumn;
        if (
          nextRow < 0 ||
          nextRow >= height ||
          nextColumn < 0 ||
          nextColumn >= width
        )
          return;
        const next = nextRow * width + nextColumn;
        if (visited[next]) return;
        visited[next] = 1;
        const candidateIntensity = intensity(next);
        const matchesCriterion =
          criterion === "seed"
            ? isFixedSeedMatch(candidateIntensity, seedIntensity, threshold)
            : criterion === "mean"
              ? isRegionMeanMatch(
                  candidateIntensity,
                  regionSum,
                  regionCount,
                  threshold,
                )
              : isStdDevMatch(
                  candidateIntensity,
                  regionSum,
                  regionSumSq,
                  regionCount,
                  threshold,
                );
        if (matchesCriterion) {
          mask[next] = 1;
          queue.push(next);
          regionSum += candidateIntensity;
          regionSumSq += candidateIntensity ** 2;
          regionCount += 1;
        }
      });
    }

    setSegmentation({ width, height, mask });
    hasProcessedImageRef.current = true;
    setIsImageProcessed(true);
    if (!silent) {
      setIsAnimationPlaying(true);
      window.clearTimeout(animationTimeoutRef.current);
      animationTimeoutRef.current = window.setTimeout(
        () => setIsAnimationPlaying(false),
        3000,
      );
      notifyS("Process Completed !!");
    }
  };

  processImageRef.current = processImage;

  useEffect(() => {
    if (hasProcessedImageRef.current) {
      processImageRef.current?.({ silent: true });
    }
  }, [connectivity, criterion, threshold]);

  //sets variable which defines which tab is active
  const [tabValue, setTabValue] = useState(0);

  var indexTabValue = tabValue;

  const initialImages = [sample1, sample2, sample3, sample4];

  // State to hold the images
  const [images, setImages] = useState(initialImages);

  const [selectedImage, setSelectedImage] = useState(0);

  useEffect(() => {
    if (
      !segmentation ||
      !sourceCanvasRef.current ||
      !overlayCanvasRef.current ||
      !finalCanvasRef.current
    )
      return;
    const source = sourceCanvasRef.current;
    const { width, height, mask } = segmentation;
    const overlay = overlayCanvasRef.current;
    const final = finalCanvasRef.current;
    [overlay, final].forEach((canvas) => {
      canvas.width = width;
      canvas.height = height;
    });

    const overlayContext = overlay.getContext("2d");
    overlayContext.drawImage(source, 0, 0, width, height);
    const overlayLayer = document.createElement("canvas");
    overlayLayer.width = width;
    overlayLayer.height = height;
    const overlayPixels = overlayLayer
      .getContext("2d")
      .createImageData(width, height);
    const finalPixels = final.getContext("2d").createImageData(width, height);
    for (let index = 0; index < mask.length; index += 1) {
      const offset = index * 4;
      if (mask[index]) {
        overlayPixels.data[offset] = 255;
        overlayPixels.data[offset + 1] = 0;
        overlayPixels.data[offset + 2] = 0;
        overlayPixels.data[offset + 3] = 110;
        finalPixels.data[offset] = 255;
        finalPixels.data[offset + 1] = 255;
        finalPixels.data[offset + 2] = 255;
      }
      finalPixels.data[offset + 3] = 255;
    }
    overlayLayer.getContext("2d").putImageData(overlayPixels, 0, 0);
    overlayContext.drawImage(overlayLayer, 0, 0);
    final.getContext("2d").putImageData(finalPixels, 0, 0);
  }, [segmentation]);

  useEffect(
    () => () => {
      window.clearTimeout(animationTimeoutRef.current);
      window.clearTimeout(inputHighlightTimeoutRef.current);
      uploadedImageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  const resetImageOutput = () => {
    clearSegmentation();
    setHoveredPixel(null);
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notifyE("Choose a valid image file.");
      event.target.value = "";
      return;
    }

    const imageUrl = URL.createObjectURL(file);
    uploadedImageUrlsRef.current.push(imageUrl);
    setImages((previousImages) => [...previousImages, imageUrl]);
    setSelectedImage(images.length);
    setUploadedImageName(file.name);
    setSeed(null);
    resetImageOutput();
    highlightInputImage();
  };

  const handleImageClick = (index) => {
    setSelectedImage(index);
    setUploadedImageName(null);
    setSeed(null);
    resetImageOutput();
    highlightInputImage();
  };

  const handleCloseModal = () => {
    setOpenInstructionsModal(false); // Close the modal
  };

  const handleClose2Modal = () => {
    setOpenRegionModal(false); // Close the modal
  };

  return (
    <>
      <div id="main-box" className="region-growing-page">
        <div id="top-header">
          {/* Hamburger Icon for Mobile */}

          {/* Drawer for Mobile View */}

          {/* Tabs for Desktop */}
          <h2 className="header-heading">Region Growing Segmentation</h2>
          <div id="header_button">
            <Button id="sound-btn" title="Play" ref={voicePlay}>
              <img
                src={voice}
                alt="voice"
                style={{ width: "40px", height: "auto" }}
              />
            </Button>

            <Button ref={voicePause} title="Pause" style={{ display: "none" }}>
              <img
                src={voice_pause}
                alt="voice"
                style={{ width: "40px", height: "auto" }}
              />
            </Button>

            <Button
              id="instruction-btn"
              className="rg-header-button"
              onClick={instr}
            >
              Instructions
            </Button>
          </div>

          {/* Instructions Modal */}
          <Dialog
            className="rg-instructions-dialog"
            open={openInstructionsModal}
            onClose={handleCloseModal}
            aria-labelledby="instructions-dialog-title"
            aria-describedby="instructions-dialog-description"
            BackdropProps={{ className: "rg-instructions-backdrop" }}
            PaperProps={{ className: "rg-instructions-paper" }}
          >
            <DialogTitle id="instructions-dialog-title">
              Instructions – Region Growing
            </DialogTitle>
            <DialogContent
              id="instructions-dialog-description"
              className="rg-instructions-content"
            >
              {getInstructions()}
            </DialogContent>
            <DialogActions>
              <Button
                onClick={handleCloseModal}
                className="rg-instructions-close"
                color="primary"
              >
                Close
              </Button>
            </DialogActions>
          </Dialog>
        </div>

        <div id="mainbox" className="rg-main-content">
          <TabPanel tabValue={tabValue} index={0}>
            <div className="flex-container rg-workspace">
              <div className="flex-item-left rg-tools-column">
                <div id="left_bar">
                  <Box
                    className="rg-tools-panel"
                    sx={{
                      width: "100%",
                      height: "85%",
                      display: "flex",
                      flexDirection: "column",
                      border: 1,
                      borderRadius: 2,
                    }}
                  >
                    <Box
                      className="rg-tools-heading"
                      sx={{
                        p: 0,
                        position: "sticky",
                        alignItems: "center",
                        borderBottom: 1,
                        borderTopLeftRadius: 8,
                        borderTopRightRadius: 8,
                        borderColor: "divider",
                        backgroundColor: "#1D2A6D",
                        color: "#fff5ee",
                        height: "50px",
                        display: "flex",
                        alignContent: "center",
                        justifyContent: "center",
                      }}
                    >
                      <h3 style={{ margin: "5px 0px" }}>
                        Region Growing Tools
                      </h3>
                    </Box>

                    <Box
                      className="rg-tools-content"
                      sx={{
                        p: 2,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                        alignContent: "center",
                        justifyContent: "center",
                        textAlign: "center",
                        overflowY: "scroll",
                        "&::-webkit-scrollbar": { width: "5px" },
                        "&::-webkit-scrollbar-thumb": {
                          backgroundColor: "#555",
                          borderRadius: 2,
                        },
                      }}
                    >
                      <div className="contentog">
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Choose an Image:
                        </h4>

                        <div className="image-grid rg-image-grid">
                          <div className="rg-sample-row">
                            <button
                              type="button"
                              className={`gridImage rg-sample-tile ${selectedImage === 0 ? "is-selected" : ""}`}
                              aria-pressed={selectedImage === 0}
                              onClick={() => handleImageClick(0)}
                            >
                              <img src={sample1} alt="Sample 1" />
                            </button>
                            <button
                              type="button"
                              className={`gridImage rg-sample-tile ${selectedImage === 1 ? "is-selected" : ""}`}
                              aria-pressed={selectedImage === 1}
                              onClick={() => handleImageClick(1)}
                            >
                              <img src={sample2} alt="Sample 2" />
                            </button>
                          </div>
                          <div className="rg-sample-row">
                            <button
                              type="button"
                              className={`gridImage rg-sample-tile ${selectedImage === 2 ? "is-selected" : ""}`}
                              aria-pressed={selectedImage === 2}
                              onClick={() => handleImageClick(2)}
                            >
                              <img src={sample3} alt="Sample 3" />
                            </button>
                            <button
                              type="button"
                              className={`gridImage rg-sample-tile ${selectedImage === 3 ? "is-selected" : ""}`}
                              aria-pressed={selectedImage === 3}
                              onClick={() => handleImageClick(3)}
                            >
                              <img src={sample4} alt="Sample 4" />
                            </button>
                          </div>
                          {images.slice(4).map((image, index) => (
                            <div className="rg-sample-row" key={image}>
                              <button
                                type="button"
                                className={`gridImage rg-sample-tile rg-uploaded-tile ${selectedImage === index + 4 ? "is-selected" : ""}`}
                                aria-pressed={selectedImage === index + 4}
                                onClick={() => handleImageClick(index + 4)}
                              >
                                <img
                                  src={image}
                                  alt={`Uploaded image ${index + 1}`}
                                />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="rg-upload-control">
                          <label htmlFor="file-upload" className="upload-btn">
                            <svg
                              className="upload-icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              aria-hidden="true"
                            >
                              <path d="M12 16V4" />
                              <path d="m8 8 4-4 4 4" />
                              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                            </svg>
                            Upload image
                          </label>
                          <input
                            id="file-upload"
                            type="file"
                            accept="image/*"
                            onChange={handleImageChange}
                          />
                          {uploadedImageName && (
                            <p className="rg-upload-success">
                              {uploadedImageName} selected
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="rg-parameter-controls">
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Homogeneity Criterion:
                        </h4>
                        <select
                          value={criterion}
                          aria-label="Homogeneity criterion"
                          onChange={(e) => {
                            const nextCriterion = e.target.value;
                            setCriterion(nextCriterion);
                            setThreshold(nextCriterion === "stdDev" ? 15 : 25);
                          }}
                        >
                          <option value="seed">
                            Absolute Intensity Difference (|I(p) − I(seed)| ≤ T)
                          </option>
                          <option value="mean">
                            Region Mean (|I(p) − μ| ≤ T)
                          </option>
                          <option value="stdDev">
                            Std Deviation (σ_new ≤ T)
                          </option>
                        </select>
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          {criterion === "seed"
                            ? "Fixed Seed"
                            : criterion === "mean"
                              ? "Region Mean"
                              : "Std Deviation"}{" "}
                          Threshold: {threshold}
                        </h4>
                        <input
                          type="range"
                          min="0"
                          max={criterion === "stdDev" ? 80 : 255}
                          value={threshold}
                          aria-label="Intensity threshold"
                          onChange={(e) => {
                            setThreshold(Number(e.target.value));
                          }}
                        />
                        <h4
                          style={{
                            margin: "5px 0px",
                            textAlign: "left",
                            color: "#444444",
                          }}
                        >
                          Connectivity:
                        </h4>
                        <select
                          value={connectivity}
                          aria-label="Pixel connectivity"
                          onChange={(e) => {
                            setConnectivity(Number(e.target.value));
                          }}
                        >
                          <option value={4}>4-Connectivity</option>
                          <option value={8}>8-Connectivity</option>
                        </select>
                      </div>
                    </Box>
                  </Box>
                </div>
              </div>
              <div className="flex-item-right rg-results-column">
                <div className="content rg-intro">
                  <h2 style={{ margin: "5px 0px" }}>Region Growing</h2>
                  <h4 style={{ margin: "5px 0px", color: "#444444" }}>
                    In this experiment we are going to check how region growing
                    works.
                  </h4>
                </div>
                <div className="input_output">
                  <div id="sampling_area">
                    <Box
                      className={`rg-image-card rg-input-card ${isInputImageHighlighted ? "is-animating" : ""}`}
                      sx={{
                        width: "50%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        border: 1,
                        borderRadius: 2,
                        marginRight: "5%",
                      }}
                    >
                      <Box
                        className="rg-image-card-header"
                        sx={{
                          p: 2,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: "#EAF2F9",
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
                        className="rg-image-card-body"
                        sx={{
                          p: 2,
                          height: "280px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                        }}
                      >
                        <div className="rg-input-image-stage">
                          <img
                            ref={inputImageRef}
                            onLoad={handleImageLoad}
                            onMouseMove={handleMouseMove}
                            onMouseLeave={() => setHoveredPixel(null)}
                            onClick={confirmSeed}
                            id="inputImage"
                            src={images[selectedImage]}
                            alt="Input Image"
                            className="rg-source-image"
                          />
                          {seed && imageDimensions && (
                            <span
                              className="rg-seed-marker"
                              aria-label={`Selected seed at column ${seed.x + 1}, row ${seed.y + 1}`}
                              style={{
                                left: `${((seed.x + 0.5) / imageDimensions.width) * 100}%`,
                                top: `${((seed.y + 0.5) / imageDimensions.height) * 100}%`,
                              }}
                            />
                          )}
                          {hoveredPixel && imageDimensions && (
                            <span
                              className="rg-hover-preview"
                              style={{
                                left: `${((hoveredPixel.x + 0.5) / imageDimensions.width) * 100}%`,
                                top: `${((hoveredPixel.y + 0.5) / imageDimensions.height) * 100}%`,
                              }}
                            >
                              ({hoveredPixel.x + 1}, {hoveredPixel.y + 1}) ·{" "}
                              {hoveredPixel.intensity}
                            </span>
                          )}
                        </div>
                        <canvas
                          ref={sourceCanvasRef}
                          hidden
                          aria-hidden="true"
                        />
                        <p
                          className={`rg-image-caption ${seed ? "" : "rg-seed-prompt"} ${seedPromptError ? "rg-seed-prompt-error" : ""}`}
                        >
                          {seed
                            ? `Seed selected at (${seed.x + 1}, ${seed.y + 1})`
                            : "Click the image to select a seed pixel"}
                        </p>
                      </Box>
                    </Box>
                    <Box
                      className={`rg-image-card rg-overlay-card ${isAnimationPlaying ? "is-animating" : ""}`}
                      sx={{
                        width: "50%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        border: 1,
                        borderRadius: 2,
                      }}
                    >
                      <Box
                        className="rg-image-card-header"
                        sx={{
                          p: 2,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: "#EAF2F9",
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
                        <h4 style={{ margin: "5px 0px" }}>
                          Segmentation Overlay
                        </h4>
                      </Box>
                      <Box
                        className="rg-image-card-body rg-output-body"
                        sx={{
                          p: 2,
                          height: "280px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                        }}
                      >
                        <canvas
                          ref={overlayCanvasRef}
                          className="rg-output-canvas"
                          style={{
                            display: isImageProcessed ? "block" : "none",
                          }}
                          aria-label="Original image with segmentation overlay"
                        />
                        {!isImageProcessed && (
                          <div className="process-message-container">
                            <div className="placeholder-content">
                              <div className="file-icon" aria-hidden="true">
                                <svg
                                  viewBox="0 0 24 24"
                                  width="30"
                                  height="30"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  fill="none"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                  <polyline points="14 2 14 8 20 8" />
                                  <line x1="16" y1="13" x2="8" y2="13" />
                                  <line x1="16" y1="17" x2="8" y2="17" />
                                </svg>
                              </div>
                              <p>
                                Process the image to view the segmentation
                                overlay.
                              </p>
                            </div>
                          </div>
                        )}
                        {isImageProcessed && (
                          <p className="rg-image-caption">
                            Original image with the accepted region highlighted
                          </p>
                        )}
                      </Box>
                    </Box>
                    <Box
                      className={`rg-image-card rg-output-card ${isAnimationPlaying ? "is-animating" : ""}`}
                      sx={{
                        width: "50%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        border: 1,
                        borderRadius: 2,
                      }}
                    >
                      <Box
                        className="rg-image-card-header"
                        sx={{
                          p: 2,
                          borderBottom: 1,
                          borderColor: "divider",
                          backgroundColor: "#EAF2F9",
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
                        <h4 style={{ margin: "5px 0px" }}>
                          Final Segmentation Output
                        </h4>
                      </Box>
                      <Box
                        className="rg-image-card-body rg-output-body"
                        sx={{
                          p: 2,
                          height: "280px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                        }}
                      >
                        <canvas
                          className="rg-output-canvas"
                          style={{
                            display: isImageProcessed ? "block" : "none",
                          }}
                          ref={finalCanvasRef}
                          aria-label="Region-growing output image"
                        />
                        {!isImageProcessed && (
                          <div className="process-message-container">
                            <div className="placeholder-content">
                              <div className="file-icon" aria-hidden="true">
                                <svg
                                  viewBox="0 0 24 24"
                                  width="30"
                                  height="30"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  fill="none"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                  <polyline points="14 2 14 8 20 8" />
                                  <line x1="16" y1="13" x2="8" y2="13" />
                                  <line x1="16" y1="17" x2="8" y2="17" />
                                </svg>
                              </div>
                              <p>
                                Process the image to view the region-growing
                                segmented result.
                              </p>
                            </div>
                          </div>
                        )}
                        {isImageProcessed && (
                          <p className="rg-image-caption">
                            Segmented region from the selected seed
                          </p>
                        )}
                      </Box>
                    </Box>
                  </div>
                </div>

                <div className="rg-action-buttons">
                  <Button
                    ref={myProcess1Button}
                    className="tool_btn rg-process-button"
                    onClick={() => processImage()}
                    variant="outlined"
                    sx={{ borderColor: "#1D2A6D", color: "#1D2A6D" }}
                  >
                    Process
                    <svg
                      className="icon"
                      viewBox="0 0 30 30"
                      fill="currentColor"
                    >
                      <path d="M 19.664062 0 C 19.423063 0 19.217828 0.17120313 19.173828 0.40820312 L 18.953125 1.5839844 C 18.896125 1.8889844 18.654609 2.1166875 18.349609 2.1796875 C 18.065609 2.2386875 17.785672 2.3123906 17.513672 2.4003906 C 17.218672 2.4963906 16.897313 2.4205469 16.695312 2.1855469 L 15.919922 1.2792969 C 15.762922 1.0962969 15.498062 1.0528281 15.289062 1.1738281 L 14.710938 1.5078125 C 14.502937 1.6278125 14.408281 1.8804219 14.488281 2.1074219 L 14.884766 3.234375 C 14.987766 3.526375 14.893109 3.8437813 14.662109 4.0507812 C 14.447109 4.2437812 14.243781 4.4471094 14.050781 4.6621094 C 13.843781 4.8931094 13.526375 4.9897187 13.234375 4.8867188 L 12.105469 4.4882812 C 11.878469 4.4082812 11.627813 4.5019375 11.507812 4.7109375 L 11.171875 5.2910156 C 11.051875 5.4990156 11.097297 5.764875 11.279297 5.921875 L 11.376953 6.0058594 C 12.559953 6.0258594 13.572016 6.8720625 13.791016 8.0390625 L 13.851562 8.3574219 L 14.060547 8.1113281 C 14.519547 7.5773281 15.162172 7.2869531 15.826172 7.2519531 C 16.722172 5.8969531 18.255 5 20 5 C 22.761 5 25 7.239 25 10 C 25 11.745 24.103047 13.277875 22.748047 14.171875 C 22.713047 14.835875 22.422672 15.4795 21.888672 15.9375 L 21.642578 16.146484 L 21.960938 16.207031 C 23.127938 16.426031 23.974141 17.438094 23.994141 18.621094 L 24.078125 18.71875 C 24.235125 18.90175 24.499984 18.947172 24.708984 18.826172 L 25.289062 18.490234 C 25.497062 18.370234 25.591719 18.119578 25.511719 17.892578 L 25.113281 16.763672 C 25.010281 16.471672 25.106891 16.154266 25.337891 15.947266 C 25.552891 15.754266 25.756219 15.550938 25.949219 15.335938 C 26.156219 15.104938 26.473625 15.010281 26.765625 15.113281 L 27.892578 15.509766 C 28.119578 15.589766 28.372187 15.496109 28.492188 15.287109 L 28.826172 14.707031 C 28.946172 14.499031 28.902703 14.235125 28.720703 14.078125 L 27.814453 13.300781 C 27.579453 13.098781 27.503609 12.777422 27.599609 12.482422 C 27.687609 12.210422 27.761312 11.932438 27.820312 11.648438 C 27.883312 11.344437 28.111016 11.102922 28.416016 11.044922 L 29.591797 10.822266 C 29.828797 10.781266 30 10.576938 30 10.335938 L 30 9.6640625 C 30 9.4230625 29.828797 9.2178281 29.591797 9.1738281 L 28.416016 8.953125 C 28.111016 8.896125 27.883312 8.6546094 27.820312 8.3496094 C 27.761312 8.0656094 27.687609 7.7856719 27.599609 7.5136719 C 27.503609 7.2186719 27.579453 6.8973125 27.814453 6.6953125 L 28.720703 5.9199219 C 28.903703 5.7629219 28.947172 5.4980625 28.826172 5.2890625 L 28.492188 4.7109375 C 28.372187 4.5029375 28.119578 4.4082812 27.892578 4.4882812 L 26.765625 4.8847656 C 26.473625 4.9877656 26.156219 4.8931094 25.949219 4.6621094 C 25.756219 4.4471094 25.552891 4.2437813 25.337891 4.0507812 C 25.106891 3.8437813 25.010281 3.526375 25.113281 3.234375 L 25.511719 2.1054688 C 25.591719 1.8784687 25.498063 1.6278125 25.289062 1.5078125 L 24.708984 1.171875 C 24.500984 1.051875 24.235125 1.0972969 24.078125 1.2792969 L 23.302734 2.1855469 C 23.100734 2.4205469 22.779375 2.4963906 22.484375 2.4003906 C 22.212375 2.3123906 21.932438 2.2386875 21.648438 2.1796875 C 21.344438 2.1166875 21.102922 1.8870312 21.044922 1.5820312 L 20.824219 0.40625 C 20.782219 0.17025 20.576937 0 20.335938 0 L 19.664062 0 z M 10.664062 8 C 10.423063 8 10.217828 8.17025 10.173828 8.40625 L 9.9882812 9.3945312 C 9.9112813 9.8055313 9.5838281 10.108406 9.1738281 10.191406 C 8.8328281 10.260406 8.497875 10.348078 8.171875 10.455078 C 7.775875 10.585078 7.3413125 10.487875 7.0703125 10.171875 L 6.4199219 9.4121094 C 6.2629219 9.2301094 5.9970625 9.1866406 5.7890625 9.3066406 L 5.2109375 9.640625 C 5.0019375 9.760625 4.9082812 10.013234 4.9882812 10.240234 L 5.3242188 11.191406 C 5.4622188 11.585406 5.3305312 12.009109 5.0195312 12.287109 C 4.7625312 12.517109 4.5180625 12.760578 4.2890625 13.017578 C 4.0110625 13.328578 3.5873594 13.460266 3.1933594 13.322266 L 2.2402344 12.988281 C 2.0132344 12.908281 1.7625781 13.002937 1.6425781 13.210938 L 1.3066406 13.789062 C 1.1856406 13.998062 1.2310625 14.262922 1.4140625 14.419922 L 2.1738281 15.070312 C 2.4898281 15.341313 2.5870312 15.775875 2.4570312 16.171875 C 2.3500312 16.497875 2.2623594 16.832828 2.1933594 17.173828 C 2.1103594 17.583828 1.8074844 17.911281 1.3964844 17.988281 L 0.40820312 18.173828 C 0.17120313 18.217828 0 18.423063 0 18.664062 L 0 19.335938 C 0 19.576937 0.17025 19.782172 0.40625 19.826172 L 1.3945312 20.011719 C 1.8055312 20.088719 2.1084062 20.416172 2.1914062 20.826172 C 2.2604063 21.168172 2.3480781 21.502125 2.4550781 21.828125 C 2.5850781 22.224125 2.487875 22.658687 2.171875 22.929688 L 1.4121094 23.580078 C 1.2301094 23.737078 1.1866406 24.002938 1.3066406 24.210938 L 1.640625 24.789062 C 1.760625 24.998062 2.0132344 25.091719 2.2402344 25.011719 L 3.1914062 24.675781 C 3.5854063 24.537781 4.0091094 24.669469 4.2871094 24.980469 C 4.5171094 25.237469 4.7605781 25.481938 5.0175781 25.710938 C 5.3285781 25.988937 5.4602656 26.412641 5.3222656 26.806641 L 4.9882812 27.759766 C 4.9082812 27.986766 5.0029375 28.237422 5.2109375 28.357422 L 5.7890625 28.693359 C 5.9980625 28.814359 6.2629219 28.768937 6.4199219 28.585938 L 7.0703125 27.826172 C 7.3413125 27.510172 7.775875 27.412969 8.171875 27.542969 C 8.497875 27.649969 8.8328281 27.737641 9.1738281 27.806641 C 9.5838281 27.889641 9.9112813 28.192516 9.9882812 28.603516 L 10.173828 29.591797 C 10.217828 29.828797 10.423063 30 10.664062 30 L 11.335938 30 C 11.576938 30 11.782219 29.82875 11.824219 29.59375 L 12.009766 28.605469 C 12.086766 28.194469 12.414219 27.891594 12.824219 27.808594 C 13.166219 27.739594 13.500172 27.651922 13.826172 27.544922 C 14.222172 27.414922 14.656734 27.512125 14.927734 27.828125 L 15.578125 28.587891 C 15.735125 28.769891 15.999031 28.815313 16.207031 28.695312 L 16.787109 28.359375 C 16.996109 28.239375 17.089766 27.988719 17.009766 27.761719 L 16.675781 26.808594 C 16.537781 26.414594 16.669469 25.990891 16.980469 25.712891 C 17.237469 25.482891 17.481938 25.239422 17.710938 24.982422 C 17.988937 24.671422 18.413641 24.539734 18.806641 24.677734 L 19.759766 25.011719 C 19.986766 25.091719 20.237422 24.997062 20.357422 24.789062 L 20.693359 24.210938 C 20.814359 24.001937 20.768937 23.737078 20.585938 23.580078 L 19.826172 22.929688 C 19.510172 22.658688 19.412969 22.224125 19.542969 21.828125 C 19.649969 21.502125 19.737641 21.167172 19.806641 20.826172 C 19.889641 20.416172 20.192516 20.088719 20.603516 20.011719 L 21.591797 19.826172 C 21.828797 19.782172 22 19.576937 22 19.335938 L 22 18.664062 C 22 18.423063 21.82875 18.218781 21.59375 18.175781 L 20.605469 17.990234 C 20.194469 17.913234 19.891594 17.583828 19.808594 17.173828 C 19.739594 16.832828 19.651922 16.497875 19.544922 16.171875 C 19.414922 15.775875 19.512125 15.343266 19.828125 15.072266 L 20.587891 14.421875 C 20.769891 14.264875 20.815313 13.999016 20.695312 13.791016 L 20.359375 13.210938 C 20.239375 13.001937 19.988719 12.908281 19.761719 12.988281 L 18.808594 13.324219 C 18.414594 13.462219 17.990891 13.330531 17.712891 13.019531 C 17.482891 12.762531 17.239422 12.518062 16.982422 12.289062 C 16.671422 12.011063 16.539734 11.587359 16.677734 11.193359 L 17.011719 10.240234 C 17.091719 10.013234 16.997062 9.7625781 16.789062 9.6425781 L 16.210938 9.3066406 C 16.001938 9.1856406 15.737078 9.2310625 15.580078 9.4140625 L 14.929688 10.173828 C 14.658687 10.489828 14.224125 10.587031 13.828125 10.457031 C 13.502125 10.350031 13.167172 10.262359 12.826172 10.193359 C 12.416172 10.110359 12.088719 9.8074844 12.011719 9.3964844 L 11.826172 8.4082031 C 11.782172 8.1712031 11.576937 8 11.335938 8 L 10.664062 8 z M 20 9 A 1 1 0 0 0 19 10 A 1 1 0 0 0 20 11 A 1 1 0 0 0 21 10 A 1 1 0 0 0 20 9 z M 11 13 C 14.314 13 17 15.686 17 19 C 17 22.314 14.314 25 11 25 C 7.686 25 5 22.314 5 19 C 5 15.686 7.686 13 11 13 z M 11 17 C 9.895 17 9 17.895 9 19 C 9 20.105 9.895 21 11 21 C 12.105 21 13 20.105 13 19 C 13 17.895 12.105 17 11 17 z"></path>
                    </svg>
                  </Button>

                  <Button
                    className="tool_btn print_btn"
                    onClick={handlePrint}
                    variant="outlined"
                    sx={{ borderColor: "#1D2A6D", color: "#1D2A6D" }}
                  >
                    Print
                    <svg
                      className="icon"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M6 8V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2v3h2c1.1 0 2 .9 2 2v8c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V10c0-1.1.9-2 2-2h2zm2-3h8V5H8v3zM4 10v8h16V10H4zm8 10h-2v2h2v-2z" />
                    </svg>
                  </Button>
                  <Button
                    className="tool_btn "
                    onClick={exp}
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

                <ToastContainer />

                <Dialog
                  className="rg-concept-dialog-root"
                  open={openRegionModal}
                  onClose={handleClose2Modal}
                  disableScrollLock
                  BackdropProps={{ className: "rg-concept-backdrop" }}
                  aria-labelledby="explanation-dialog-title"
                  aria-describedby="explanation-dialog-description"
                  PaperProps={{
                    id: "explanation-dialog",
                    className: "rg-concept-dialog",
                  }}
                >
                  <DialogContent
                    id="explanation-dialog-description"
                    className="sim-rg-concept-dialog-content"
                    sx={{ padding: 0, overflow: "hidden" }}
                  >
                    {openRegionModal && (
                      <RegionGrowing onClose={handleClose2Modal} />
                    )}
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </TabPanel>
          <div id="bottom-footer">&copy; 2026 Virtual Labs, IIT Roorkee</div>
        </div>
      </div>
    </>
  );
}

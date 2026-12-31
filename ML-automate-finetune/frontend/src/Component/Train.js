import React, { useCallback, useEffect, useState } from "react";
import { Badge, Button, Col, Form, Row } from "react-bootstrap";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faOsi } from "@fortawesome/free-brands-svg-icons";

import Loader from "./Sub_component/Loader";
import PipelineEmptyState from "./Sub_component/PipelineEmptyState";
import AnimatedGauge from "./Sub_component/AnimatedGauge";
import DownloadIcon from "./Sub_component/DownloadIcon";
import Server from "./Server/Server";

const server = new Server();

const ALGORITHMS = {
  Regression: [
    { id: "linear", label: "Linear Regression" },
    { id: "polynomial", label: "Polynomial Regression (deg=2)" },
    { id: "ridge", label: "Ridge Regression (L2)" },
    { id: "lasso", label: "Lasso Regression (L1)" },
    { id: "decisiontree", label: "Decision Tree Regressor" },
    { id: "randomforest", label: "Random Forest Regressor" },
    { id: "gradientboosting", label: "Gradient Boosting Regressor" },
    { id: "svr", label: "Support Vector Regressor (SVR)" },
  ],
  Classification: [
    { id: "logistic", label: "Logistic Regression" },
    { id: "knn", label: "K-Nearest Neighbors (KNN)" },
    { id: "svc", label: "Support Vector Classifier (SVC)" },
    { id: "decisiontree", label: "Decision Tree Classifier" },
    { id: "randomforest", label: "Random Forest Classifier" },
    { id: "gradientboosting", label: "Gradient Boosting Classifier" },
    { id: "naivebayes", label: "Gaussian Naive Bayes" },
  ],
  Recommendation: [
    { id: "popularity", label: "Popularity-Based" },
  ],
};

function Train({ onStatusChange, connectionStatus }) {
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(true);
  const [isTraining, setIsTraining] = useState(false);

  const [columns, setColumns] = useState([]);
  const [problem, setProblem] = useState("Classification");
  const [algorithm, setAlgorithm] = useState("randomforest");
  const [target, setTarget] = useState("");
  const [itemColumn, setItemColumn] = useState("");
  const [userColumn, setUserColumn] = useState("");
  const [splitValue, setSplitValue] = useState(80);
  const [metrics, setMetrics] = useState(null);
  const [activeResultsTab, setActiveResultsTab] = useState("dashboard");

  const loadColumns = useCallback(async () => {
    setIsLoading(true);
    const online = await server.test();
    if (!online) {
      setIsLoading(false);
      return;
    }

    try {
      const [colRes, statusRes] = await Promise.all([server.fetch_column(), server.getStatus()]);
      const cols = colRes.data || [];
      setColumns(cols);
      if (cols.length > 0) {
        const initialTarget = statusRes.target_column || cols[cols.length - 1];
        const availableItemColumns = cols.filter((col) => col !== initialTarget);
        setTarget(initialTarget);
        setItemColumn(statusRes.item_column || availableItemColumns[0] || "");
        setUserColumn(
          statusRes.user_column ||
          (availableItemColumns.includes("user_id") ? "user_id" : availableItemColumns[1] || availableItemColumns[0] || "")
        );
      }
      if (statusRes.problem) setProblem(statusRes.problem);
      if (statusRes.algorithm) setAlgorithm(statusRes.algorithm);

      if (statusRes.model_trained) {
        try {
          const paramRes = await server.get_parameter();
          if (paramRes.data?.baseline_metrics) {
            setMetrics({
              ...paramRes.data.baseline_metrics,
              status: "positive",
              problem: paramRes.data.problem,
              algorithm: paramRes.data.algorithem,
              target: paramRes.data.target,
            });
            setActiveResultsTab("dashboard");
          }
        } catch {
          // ignore if not trained yet
        }
      }
    } catch (err) {
      console.error("Error loading training page:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connectionStatus === "offline") {
      setIsLoading(false);
      return;
    }
    loadColumns();
  }, [connectionStatus, loadColumns]);

  const handleProblemChange = (nextProb) => {
    setProblem(nextProb);
    setAlgorithm(ALGORITHMS[nextProb][0].id);
    setActiveResultsTab("dashboard");

    if (nextProb === "Recommendation") {
      const availableItemColumns = columns.filter((col) => col !== target);
      if (!itemColumn && availableItemColumns.length > 0) {
        setItemColumn(availableItemColumns[0]);
      }

      if (!userColumn) {
        const availableUserColumns = availableItemColumns.filter((col) => col !== itemColumn);
        setUserColumn(
          availableUserColumns.includes("user_id")
            ? "user_id"
            : availableUserColumns[0] || availableItemColumns[0] || ""
        );
      }
    }
  };

  const handleBuildModel = async () => {
    if (!target) {
      toast.error("Please select a target column.");
      return;
    }
    if (problem === "Recommendation" && !itemColumn) {
      toast.error("Please select an Item ID column.");
      return;
    }
    setIsTraining(true);
    try {
      const res = await server.model_build(
        problem,
        algorithm,
        splitValue,
        target,
        itemColumn,
        userColumn,
      );
      if (res.data?.status === "positive") {
        setMetrics(res.data);
        setActiveResultsTab("dashboard");
        if (onStatusChange) await onStatusChange();
        toast.success("Model trained and evaluated!");
      } else {
        toast.error(res.data?.error || "Failed to build model.");
      }
    } catch (err) {
      toast.error(err.message || "Error during model training.");
    } finally {
      setIsTraining(false);
    }
  };

  const handleDownloadModel = async () => {
    try {
      const res = await server.download_model();
      const blob = new Blob([res.data], { type: "application/octet-stream" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `${algorithm}_model.pkl`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Downloaded trained model (.pkl)");
    } catch {
      toast.error("Train a model before downloading.");
    }
  };

  if (isLoading) return <Loader message="Loading model training studio..." />;
  if (columns.length === 0) {
    return (
      <PipelineEmptyState
        title="No Dataset Loaded"
        message="Upload and preprocess a dataset before training a machine learning model."
        actionLabel="Go to Upload"
        actionPath="/upload"
      />
    );
  }

  return (
    <div className="workspace-grid">
      {/* Left Sidebar: Training Configuration */}
      <div className="studio-card p-3 d-flex flex-column justify-content-between">
        <div>
          <h5 className="fw-bold mb-1">4. Model Training</h5>
          <p className="text-muted small mb-3">Configure problem type, algorithm, target, and split.</p>

          <div className="mb-3">
            <Form.Label className="small fw-semibold">Problem Type</Form.Label>
            <Form.Select
              size="sm"
              value={problem}
              onChange={(e) => handleProblemChange(e.target.value)}
            >
              {["Classification", "Regression", "Recommendation"].map((prob) => (
                <option key={prob} value={prob}>
                  {prob}
                </option>
              ))}
            </Form.Select>
          </div>

          <div className="mb-3">
            <Form.Label className="small fw-semibold">Algorithm</Form.Label>
            <Form.Select size="sm" value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
              {ALGORITHMS[problem].map((algo) => (
                <option key={algo.id} value={algo.id}>
                  {algo.label}
                </option>
              ))}
            </Form.Select>
          </div>

          <div className="mb-3">
            <Form.Label className="small fw-semibold">
              {problem === "Recommendation" ? "Rating Column (y)" : "Target Column (y)"}
            </Form.Label>
            <Form.Select size="sm" value={target} onChange={(e) => setTarget(e.target.value)}>
              {columns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </Form.Select>
          </div>

          {problem === "Recommendation" && (
            <div className="mb-3">
              <Form.Label className="small fw-semibold">Item ID Column</Form.Label>
              <Form.Select size="sm" value={itemColumn} onChange={(e) => setItemColumn(e.target.value)}>
                <option value="">Select item column</option>
                {columns
                  .filter((col) => col !== target)
                  .map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
              </Form.Select>
              <Form.Text className="text-muted">
                Items are ranked by mean rating and rating count.
              </Form.Text>
            </div>
          )}

          {problem === "Recommendation" && (
            <div className="mb-3">
              <Form.Label className="small fw-semibold">User ID Column</Form.Label>
              <Form.Select size="sm" value={userColumn} onChange={(e) => setUserColumn(e.target.value)}>
                <option value="">Optional - for heatmap</option>
                {columns
                  .filter((col) => col !== target && col !== itemColumn)
                  .map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
              </Form.Select>
              <Form.Text className="text-muted">
                Used to build the User-Item Interaction Heatmap.
              </Form.Text>
            </div>
          )}

          <div className="mb-3">
            <Form.Label className="small fw-semibold d-flex justify-content-between">
              <span>Train / Test Split</span>
              <Badge bg="light" text="dark" className="border">
                {splitValue}% Train / {100 - splitValue}% Test
              </Badge>
            </Form.Label>
            <Form.Range min={50} max={90} step={5} value={splitValue} onChange={(e) => setSplitValue(Number(e.target.value))} />
          </div>

          <div className="d-grid gap-2">
            <Button variant="primary" onClick={handleBuildModel} disabled={isTraining}>
              {isTraining ? "Training Model..." : "Build & Evaluate Model"}
            </Button>
            {metrics && (
              <Button variant="outline-success" size="sm" onClick={handleDownloadModel} className="d-inline-flex align-items-center justify-content-center gap-2">
                <DownloadIcon />
                Download .pkl Model
              </Button>
            )}
          </div>
        </div>

        <Button
          variant="success"
          className="w-100 mt-3"
          disabled={!metrics}
          onClick={() => navigate("/fine_tune")}
        >
          Proceed to Finetune →
        </Button>
      </div>

      {/* Right Panel: Metrics & Visualizations */}
      <div className="studio-card p-3 training-results-panel d-flex flex-column">
        {!metrics ? (
          <div className="training-results-empty d-flex flex-column align-items-center justify-content-center flex-grow-1 text-center py-5">
            <div className="training-osi-icon">
              <FontAwesomeIcon icon={faOsi} />
            </div>
            <h5 className="fw-bold">Ready to Train</h5>
            <p className="text-muted mb-3" style={{ maxWidth: 420 }}>
              Target: <strong>{target}</strong> · Features: <strong>{Math.max(0, columns.length - 1)}</strong> · Algorithm:{" "}
              <strong>{algorithm}</strong> ({problem})
            </p>
            <Button variant="primary" onClick={handleBuildModel} disabled={isTraining}>
              {isTraining ? "Training..." : "Train Model Now"}
            </Button>
          </div>
        ) : (
          <div className="training-results-layout">
            <div
              className="nav nav-tabs mb-3 training-results-tabs"
              role="tablist"
              aria-label="Model results"
            >
              {(metrics.problem === "Recommendation"
                ? [
                    { id: "dashboard", label: "Model Performance Dashboard" },
                    { id: "heatmap", label: "User-Item Heatmap" },
                    { id: "leaderboard", label: "Top Recommended Items" },
                  ]
                : [
                    { id: "dashboard", label: "Model Performance Dashboard" },
                    { id: "confusion", label: "Confusion Matrix" },
                    { id: "importance", label: "Top Feature Importance" },
                  ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  id={`training-tab-${tab.id}`}
                  type="button"
                  className={`nav-link training-results-tab ${activeResultsTab === tab.id ? "active" : ""}`}
                  role="tab"
                  aria-selected={activeResultsTab === tab.id}
                  aria-controls={`training-panel-${tab.id}`}
                  onClick={() => setActiveResultsTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              id={`training-panel-${activeResultsTab}`}
              className="training-results-scroll"
              role="tabpanel"
              aria-labelledby={`training-tab-${activeResultsTab}`}
              tabIndex={0}
            >
              {activeResultsTab === "dashboard" && (
                <>
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 mb-3 border-bottom">
                    <div>
                      <h5 className="fw-bold mb-0">Model Performance Dashboard</h5>
                      <small className="text-muted">
                        {metrics.problem} · <strong>{metrics.algorithm}</strong> · Target: <strong>{metrics.target}</strong>
                        {metrics.train_rows ? ` · Train: ${metrics.train_rows} / Test: ${metrics.test_rows}` : ""}
                      </small>
                    </div>
                    <Badge bg="primary" className="fs-6 px-3 py-2">
                      Score: {metrics.primary_score}%
                    </Badge>
                  </div>

                  {metrics.problem === "Classification" && (
                    <Row className="g-3 text-center">
                      {[
                        { label: "Accuracy", val: metrics.accuracy, color: "#4f46e5" },
                        { label: "Precision", val: metrics.precision, color: "#0ea5e9" },
                        { label: "Recall", val: metrics.recall, color: "#10b981" },
                        { label: "F1 Score", val: metrics.f1Score, color: "#f59e0b" },
                      ].map((metric) => (
                        <Col key={metric.label} xs={6} md={3} className="d-flex flex-column align-items-center">
                          <AnimatedGauge target={metric.val} color={metric.color} />
                          <div className="fw-semibold small text-muted">{metric.label}</div>
                        </Col>
                      ))}
                    </Row>
                  )}

                  {metrics.problem === "Regression" && (
                    <div className="d-flex flex-column gap-4">
                      <Row className="g-3 align-items-center">
                        <Col md={4} className="d-flex flex-column align-items-center">
                          <AnimatedGauge target={metrics.R2pct} color="#4f46e5" />
                          <div className="fw-semibold small text-muted">R² Score ({metrics.R2score})</div>
                        </Col>
                        <Col md={8}>
                          <Row className="g-2">
                            {[
                              { label: "R² (Raw)", val: metrics.R2score },
                              { label: "MSE", val: metrics.MSE },
                              { label: "RMSE", val: metrics.RMSE },
                              { label: "MAE", val: metrics.MAE },
                            ].map((metric) => (
                              <Col key={metric.label} xs={6}>
                                <div className="kpi-card">
                                  <div className="kpi-label">{metric.label}</div>
                                  <div className="kpi-value">{metric.val}</div>
                                </div>
                              </Col>
                            ))}
                          </Row>
                        </Col>
                      </Row>

                      <Row className="g-3">
                        {metrics.actual_vs_pred?.length > 0 && (
                          <Col lg={6}>
                            <div className="border rounded p-3">
                              <h6 className="fw-bold mb-2">Actual vs Predicted (Test Sample)</h6>
                              <LineChart
                                xAxis={[{ data: metrics.actual_vs_pred.map((point) => point.index), label: "Sample #" }]}
                                series={[
                                  { data: metrics.actual_vs_pred.map((point) => point.actual), label: "Actual", color: "#0ea5e9" },
                                  { data: metrics.actual_vs_pred.map((point) => point.predicted), label: "Predicted", color: "#4f46e5" },
                                ]}
                                height={240}
                              />
                            </div>
                          </Col>
                        )}
                        <Col lg={6}>
                          <div className="border rounded p-3">
                            <h6 className="fw-bold mb-2">Error Metrics Comparison</h6>
                            <BarChart
                              series={[{ data: [metrics.MSE, metrics.RMSE, metrics.MAE], label: "Error", color: "#f59e0b" }]}
                              xAxis={[{ data: ["MSE", "RMSE", "MAE"], scaleType: "band" }]}
                              height={240}
                            />
                          </div>
                        </Col>
                      </Row>
                    </div>
                  )}

                  {metrics.problem === "Recommendation" && (
                    <Row className="g-3">
                      {[
                        { label: "Rating MSE", val: metrics.MSE },
                        { label: "Rating RMSE", val: metrics.RMSE },
                        { label: "Rating MAE", val: metrics.MAE },
                        { label: "Item Coverage", val: `${metrics.coverage}%` },
                      ].map((metric) => (
                        <Col key={metric.label} xs={6} md={3}>
                          <div className="kpi-card">
                            <div className="kpi-label">{metric.label}</div>
                            <div className="kpi-value">{metric.val}</div>
                          </div>
                        </Col>
                      ))}
                    </Row>
                  )}
                </>
              )}

              {activeResultsTab === "confusion" && (
                metrics.confusion_matrix ? (
                  <div className="training-result-card">
                    <h5 className="fw-bold mb-3">Confusion Matrix</h5>
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered text-center mb-0">
                        <thead>
                          <tr>
                            <th>Actual \ Pred</th>
                            {metrics.confusion_matrix.labels.map((label) => (
                              <th key={label}>{label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.confusion_matrix.matrix.map((row, rowIndex) => (
                            <tr key={rowIndex}>
                              <th>{metrics.confusion_matrix.labels[rowIndex]}</th>
                              {row.map((cell, columnIndex) => (
                                <td
                                  key={columnIndex}
                                  className={rowIndex === columnIndex ? "bg-success-subtle fw-bold" : ""}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="training-result-empty">
                    Confusion matrix is available for classification models.
                  </div>
                )
              )}

              {activeResultsTab === "importance" && (
                <div className="training-result-card">
                  <h5 className="fw-bold mb-3">Top Feature Importance</h5>
                  {metrics.feature_importance?.length > 0 ? (
                    <BarChart
                      series={[{ data: metrics.feature_importance.map((feature) => feature.importance), label: "Importance", color: "#4f46e5" }]}
                      xAxis={[{ data: metrics.feature_importance.map((feature) => feature.feature), scaleType: "band" }]}
                      height={360}
                    />
                  ) : (
                    <div className="training-result-empty">
                      Feature importance is not available for this model.
                    </div>
                  )}
                </div>
              )}

              {activeResultsTab === "heatmap" && (
                <div className="training-result-card">
                  <h5 className="fw-bold mb-3">User-Item Interaction Heatmap</h5>
                  {metrics.interaction_matrix?.users?.length > 0 ? (
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered text-center mb-0">
                        <thead>
                          <tr>
                            <th>User</th>
                            {metrics.interaction_matrix.items.map((item) => (
                              <th key={item}>{item}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.interaction_matrix.users.map((user, userIndex) => (
                            <tr key={user}>
                              <th>{user}</th>
                              {metrics.interaction_matrix.values[userIndex].map((value, itemIndex) => (
                                <td
                                  key={`${user}-${itemIndex}`}
                                  title={value === null ? "No rating" : `Rating: ${value}`}
                                  style={{
                                    backgroundColor: value === null
                                      ? "#f1f5f9"
                                      : `rgba(79, 70, 229, ${Math.max(0.12, Math.min(0.9, value / 5))})`,
                                    minWidth: 54,
                                  }}
                                >
                                  {value ?? "-"}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="training-result-empty">
                      Select a User ID column to show interactions.
                    </div>
                  )}
                </div>
              )}

              {activeResultsTab === "leaderboard" && (
                <div className="training-result-card">
                  <h5 className="fw-bold mb-3">Top Recommended Items</h5>
                  {metrics.top_items?.length > 0 ? (
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered mb-0">
                        <thead>
                          <tr>
                            <th>Rank</th>
                            <th>Item</th>
                            <th>Rating</th>
                            <th>Count</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.top_items.map((item, index) => (
                            <tr key={`${item.item}-${index}`}>
                              <td>{index + 1}</td>
                              <td>{String(item.item)}</td>
                              <td>{item.mean_rating}</td>
                              <td>{item.rating_count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="training-result-empty">No ranked items available.</div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Train;

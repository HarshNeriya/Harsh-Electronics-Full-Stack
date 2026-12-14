import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FiHelpCircle, FiPlus } from "react-icons/fi";
import { faq } from "../data/catalog";

export default function FAQ() {
  const id = useId();
  const reducedMotion = useReducedMotion();
  const [accordion, setAccordion] = useState({
    open: null,
    next: null,
    closing: false,
  });

  function toggle(index) {
    setAccordion((current) => {
      const next = current.next === index ? null : index;
      if (reducedMotion || (!current.closing && current.open === null))
        return { open: next, next, closing: false };
      return { open: null, next, closing: true };
    });
  }

  function finishClosing() {
    setAccordion((current) =>
      current.closing
        ? { open: current.next, next: current.next, closing: false }
        : current,
    );
  }

  return (
    <section id="faq" className="section faq" aria-labelledby={id + "-title"}>
      <div className="faq-heading">
        <span className="faq-heading-icon">
          <FiHelpCircle aria-hidden="true" />
        </span>
        <h2 id={id + "-title"}>Frequently asked questions</h2>
      </div>
      <div className="faq-accordion">
        {faq.map(([question, answer], index) => {
          const expanded = accordion.open === index;
          const buttonId = id + "-question-" + index;
          const panelId = id + "-answer-" + index;
          return (
            <article
              className="faq-item"
              key={question}
              data-expanded={expanded}
            >
              <h3>
                <button
                  type="button"
                  id={buttonId}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => toggle(index)}
                >
                  {question}
                  <span className="faq-icon">
                    <FiPlus aria-hidden="true" />
                  </span>
                </button>
              </h3>
              <div
                id={panelId}
                aria-labelledby={buttonId}
                role="region"
                aria-hidden={!expanded}
              >
                <AnimatePresence initial={false} onExitComplete={finishClosing}>
                  {expanded && (
                    <motion.div
                      className="faq-answer"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.24,
                        ease: "easeInOut",
                      }}
                    >
                      <p>{answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
